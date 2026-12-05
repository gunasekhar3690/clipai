"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  Clock,
  Download,
  Edit3,
  Film,
  FileText,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { YouTubeClipPlayer } from "@/components/video/youtube-player";
import { SocialPostBox } from "@/components/social/social-post-box";
import { resolveVideoSource, type ResolvedVideoSource } from "@/lib/video-source";
import { groupWordsIntoCues } from "@/lib/subtitles";
import { formatTime } from "@/lib/utils";
import type { AspectRatio, Clip, Project, Transcript, VideoAsset } from "@/types";

interface ProjectDetailResponse {
  project: Project;
  video: VideoAsset | null;
  transcript: Transcript | null;
  clips: Clip[];
}

function buildExportSettings(aspectRatio: AspectRatio) {
  const dimensions =
    aspectRatio === "1:1"
      ? { resolutionPreset: "1080x1080" as const, width: 1080, height: 1080 }
      : aspectRatio === "4:5"
        ? { resolutionPreset: "1080x1350" as const, width: 1080, height: 1350 }
        : aspectRatio === "16:9"
          ? { resolutionPreset: "1920x1080" as const, width: 1920, height: 1080 }
          : { resolutionPreset: "1080x1920" as const, width: 1080, height: 1920 };

  return {
    format: "mp4_h264" as const,
    ...dimensions,
    fps: 30 as const,
    videoBitrateKbps: 6500,
    crf: 19,
    audioCodec: "aac" as const,
    audioBitrateKbps: 192 as const,
    burnCaptions: true,
    includeSrt: true,
    includeVtt: true,
    includeThumbnail: true,
  };
}

function ClipCardPreview({
  clip,
  source,
  isPlaying,
  onTogglePlay,
}: {
  clip: Clip;
  source: ResolvedVideoSource;
  isPlaying: boolean;
  onTogglePlay: () => void;
}) {
  const [relTime, setRelTime] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const cues = useMemo(
    () =>
      groupWordsIntoCues(
        clip.words,
        clip.edit.startTime,
        clip.edit.endTime,
        clip.edit.captions.maxWordsPerLine,
        clip.edit.captions.uppercase
      ),
    [clip]
  );

  const activeCue = cues.find((c) => relTime >= c.start && relTime <= c.end) || cues[0];
  const aspect = clip.edit.framing.aspectRatio;
  const frameSizeClass =
    aspect === "16:9"
      ? "aspect-video w-full"
      : aspect === "1:1"
        ? "aspect-square w-full max-w-[230px]"
        : aspect === "4:5"
          ? "aspect-[4/5] w-full max-w-[210px]"
          : "aspect-[9/16] w-[180px] sm:w-[200px]";

  return (
    <div className="flex flex-col items-center justify-center bg-[#090910] p-4 border-b sm:border-b-0 sm:border-r border-white/10">
      <div
        className={`relative ${frameSizeClass} rounded-xl overflow-hidden border border-white/15 bg-black shadow-xl group`}
      >
        {/* Active Playback Layer */}
        {isPlaying && source.kind === "youtube" && source.youtubeId ? (
          <div className="absolute inset-0 overflow-hidden">
            <div
              className="absolute inset-0"
              style={{
                transform: aspect === "9:16" ? "scale(2.15)" : aspect === "1:1" ? "scale(1.5)" : "scale(1.05)",
              }}
            >
              <YouTubeClipPlayer
                videoId={source.youtubeId}
                startTime={clip.startTime}
                endTime={clip.endTime}
                currentTime={clip.startTime + relTime}
                isPlaying={isPlaying}
                loop
                onTimeUpdate={(t) => setRelTime(Math.max(0, t - clip.startTime))}
              />
            </div>
          </div>
        ) : source.kind === "html5" && source.playbackUrl ? (
          <video
            ref={videoRef}
            src={`${source.playbackUrl}#t=${clip.startTime}`}
            muted={!isPlaying}
            playsInline
            autoPlay={isPlaying}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setRelTime(Math.max(0, t - clip.startTime));
              if (t >= clip.endTime) {
                e.currentTarget.currentTime = clip.startTime;
              }
            }}
            className="h-full w-full object-cover"
          />
        ) : source.thumbnailUrl ? (
          <img
            src={source.thumbnailUrl}
            alt={clip.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={clip.thumbnailUrl}
            alt={clip.title}
            className="h-full w-full object-cover"
          />
        )}

        {/* Top Badges (checkbox sits at top-2 left-2, so place score & aspect at top-2 right-2) */}
        <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-1.5">
          <span className="rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-white">
            {aspect}
          </span>
          <Badge variant="lime" className="text-[10px] px-2 py-0.5 shadow">
            {clip.score}/100
          </Badge>
        </div>

        {/* Live Caption Preview Overlay */}
        {activeCue && (
          <div className="pointer-events-none absolute inset-x-2 bottom-10 text-center">
            <span className="inline-block rounded-md bg-black/75 px-2 py-1 text-[11px] font-extrabold text-lime-300 leading-tight shadow">
              {activeCue.text}
            </span>
          </div>
        )}

        {/* Play / Pause Button */}
        <button
          type="button"
          onClick={onTogglePlay}
          className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/35 transition-colors cursor-pointer"
          aria-label={isPlaying ? "Pause clip preview" : "Play clip preview"}
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full border border-white/25 backdrop-blur-md transition-transform group-hover:scale-105 ${
              isPlaying ? "bg-violet-600/80 opacity-0 group-hover:opacity-100" : "bg-black/70"
            }`}
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 text-white" />
            ) : (
              <Play className="h-5 w-5 text-white ml-0.5" />
            )}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={onTogglePlay}
        className="mt-2.5 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
      >
        {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        {isPlaying ? "Pause Preview" : `Preview Clip (${formatTime(clip.startTime)}–${formatTime(clip.endTime)})`}
      </button>
    </div>
  );
}

export default function ProjectClipsDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);
  const [showSourcePlayer, setShowSourcePlayer] = useState(true);
  const [regenPrompt, setRegenPrompt] = useState("");
  const [regenCount, setRegenCount] = useState<number | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);

  const { data, isLoading } = useQuery<ProjectDetailResponse>({
    queryKey: ["project", id],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${id}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
  });

  const regenAllMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/projects/${id}/clips/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clipCount: regenCount ?? data?.project.config.clipCount ?? 5,
          aiInstructions: regenPrompt || data?.project.config.aiInstructions,
        }),
      });
      if (!res.ok) throw new Error("Regeneration failed");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project", id] });
    },
  });

  const regenSingleMutation = useMutation({
    mutationFn: async (clipId: string) => {
      const res = await fetch(`/api/clips/${clipId}/regenerate`, { method: "POST" });
      if (!res.ok) throw new Error("Clip regeneration failed");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project", id] });
    },
  });

  const autoCaptionMutation = useMutation({
    mutationFn: async (file?: File) => {
      let res: Response;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        res = await fetch(`/api/projects/${id}/autocaptions`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/projects/${id}/autocaptions`, { method: "POST" });
      }
      if (!res.ok) throw new Error("Auto-captioning failed");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project", id] });
    },
  });

  const attachSourceMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const upRes = await fetch("/api/upload", { method: "POST", body: form });
      const upData = (await upRes.json()) as {
        playbackUrl?: string;
        fileName?: string;
        sizeBytes?: number;
        error?: string;
      };
      if (!upRes.ok || !upData.playbackUrl) {
        throw new Error(upData.error || "Upload failed");
      }
      const patchRes = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attachedPlaybackUrl: upData.playbackUrl,
          attachedFileName: upData.fileName,
          attachedSizeBytes: upData.sizeBytes,
        }),
      });
      if (!patchRes.ok) throw new Error("Failed to attach video");
      return patchRes.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["project", id] });
    },
  });

  const batchExportMutation = useMutation({
    mutationFn: async (clipIds: string[]) => {
      const res = await fetch("/api/renders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clipIds,
          settings: buildExportSettings(project?.config.aspectRatio || "9:16"),
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || "Batch export failed");
      }
      return res.json();
    },
    onSuccess: () => {
      router.push("/exports");
    },
  });

  const exportClipMutation = useMutation({
    mutationFn: async (clip: Clip) => {
      const res = await fetch("/api/renders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clipIds: [clip.id],
          settings: buildExportSettings(clip.edit.framing.aspectRatio),
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || "Could not start clip export");
      }
      return res.json();
    },
    onSuccess: () => {
      router.push("/exports");
    },
  });

  const project = data?.project;
  const video = data?.video;
  const clips = data?.clips || [];
  const transcript = data?.transcript;
  const source = useMemo(() => resolveVideoSource(project, video), [project, video]);

  const toggleSelect = (clipId: string) => {
    setSelectedIds((prev) =>
      prev.includes(clipId) ? prev.filter((item) => item !== clipId) : [...prev, clipId]
    );
  };

  return (
    <StudioShell
      title={project?.title || "Project Clips"}
      subtitle={
        project
          ? `${clips.length} AI-ranked clips • ${project.contentGenre || "Genre pending"} • ${project.config.aspectRatio} • Target ${project.config.targetDuration}s`
          : "Loading AI clip proposals..."
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowSourcePlayer((v) => !v)}
          >
            <Film className="h-4 w-4" />
            {showSourcePlayer ? "Hide Source Video" : "Show Source Video"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={autoCaptionMutation.isPending}
            onClick={() => autoCaptionMutation.mutate(undefined)}
          >
            <Sparkles className={`h-4 w-4 ${autoCaptionMutation.isPending ? "animate-spin" : ""}`} />
            {autoCaptionMutation.isPending ? "Running Whisper..." : "Refresh Auto-Captions"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowTranscript((v) => !v)}
          >
            <FileText className="h-4 w-4" />
            {showTranscript ? "Hide Transcript" : "Full Transcript"}
          </Button>
          <Button
            variant="lime"
            size="sm"
            disabled={clips.length === 0 || batchExportMutation.isPending}
            onClick={() =>
              batchExportMutation.mutate(
                selectedIds.length > 0 ? selectedIds : clips.map((c) => c.id)
              )
            }
          >
            <Download className="h-4 w-4" />
            {selectedIds.length > 0
              ? `Download selected (${selectedIds.length})`
              : `Download all clips (${clips.length})`}
          </Button>
        </div>
      }
    >
      {/* Source Video Verification Panel */}
      {showSourcePlayer && (source.kind === "youtube" || source.kind === "html5") && (
        <Card className="p-4 mb-6">
          <div className="flex flex-col md:flex-row gap-4 items-start">
            <div className="w-full md:w-80 aspect-video rounded-xl overflow-hidden border border-white/15 bg-black shrink-0">
              {source.kind === "youtube" && source.youtubeId ? (
                <iframe
                  title={project?.title || "Source YouTube Video"}
                  src={`https://www.youtube.com/embed/${source.youtubeId}?rel=0`}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={source.playbackUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain bg-black"
                />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="cyan">
                  {source.kind === "youtube" ? "YouTube Source Linked" : "Uploaded Video Ready"}
                </Badge>
                <span className="text-xs font-mono text-slate-400">
                  {formatTime(video?.duration || 180)} total
                </span>
              </div>
              <h2 className="font-display text-base font-bold text-white">
                {project?.title}
              </h2>
              <p className="text-xs text-slate-400 break-all">
                {project?.sourceUrl || video?.fileName}
              </p>
              <p className="text-xs text-slate-300">
                Click <strong>Preview Clip</strong> on any card below to play that exact AI-detected segment, or click <strong>Open in Clip Editor</strong> to adjust trim, 9:16 crop, captions, audio, and effects.
              </p>
              {source.kind === "youtube" && (
                <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-amber-200 leading-relaxed max-w-xl">
                    <strong>Note on YouTube MP4 Export:</strong> YouTube blocks server-side video/audio stream downloads (HTTP 403). Browser previews play from YouTube, while local MP4 exports need an uploaded MP4/MOV/WebM source for full moving video & audible audio.
                  </p>
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-zinc-950 cursor-pointer hover:bg-amber-300">
                    <UploadCloud className="h-3.5 w-3.5" />
                    {attachSourceMutation.isPending ? "Uploading..." : "Attach Local MP4 for Full Export"}
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                      className="hidden"
                      disabled={attachSourceMutation.isPending}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) attachSourceMutation.mutate(f);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* AI Regeneration Bar */}
      <Card className="p-4 mb-6 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-violet-300 shrink-0">
          <Wand2 className="h-4 w-4" />
          Re-steer AI Selection:
        </div>
        <Input
          value={regenPrompt}
          onChange={(e) => setRegenPrompt(e.target.value)}
          placeholder='e.g. "only clips about pricing", "high-energy hooks", "beginner advice"'
          className="flex-1 h-9"
        />
        <select
          aria-label="Regenerate clip count"
          value={regenCount ?? project?.config.clipCount ?? 5}
          onChange={(e) => setRegenCount(Number(e.target.value))}
          className="h-9 rounded-xl border border-white/12 bg-black/40 px-3 text-xs font-semibold text-white"
        >
          {[3, 5, 8, 10, 15].map((n) => (
            <option key={n} value={n}>
              {n} clips
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="cyan"
          disabled={regenAllMutation.isPending}
          onClick={() => regenAllMutation.mutate()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${regenAllMutation.isPending ? "animate-spin" : ""}`} />
          Regenerate All
        </Button>
      </Card>

      {transcript && transcript.wordTimestamps.length === 0 && (
        <Card className="mb-6 border-amber-500/30 bg-amber-500/5 p-4 text-xs leading-relaxed text-amber-100">
          <strong>Speech analysis was unavailable.</strong>{" "}
          {transcript.note || "These suggestions use video details and timeline moments rather than spoken content."}
        </Card>
      )}

      {exportClipMutation.isError && (
        <Card className="mb-6 border-rose-500/30 bg-rose-500/5 p-4 text-xs text-rose-200">
          {exportClipMutation.error.message}
        </Card>
      )}

      {/* Optional Full Transcript Drawer */}
      {showTranscript && transcript && (
        <Card className="p-5 mb-6 max-h-72 overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-white">
              Whisper Transcript ({transcript.language.toUpperCase()})
            </h3>
            <span className="text-xs text-slate-400">
              {transcript.wordTimestamps.length} word timestamps
            </span>
          </div>
          <div className="space-y-2.5 text-xs">
            {transcript.segments.map((seg) => (
              <div key={seg.id} className="flex gap-3 rounded-xl bg-white/[0.02] p-2.5">
                <span className="font-mono text-cyan-300 shrink-0">
                  {formatTime(seg.start)}
                </span>
                <div>
                  <span className="font-semibold text-violet-300 mr-2">{seg.speaker}:</span>
                  <span className="text-slate-300">{seg.text}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Ranked Clips List */}
      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-white/[0.04] animate-pulse border border-white/10" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {clips.map((clip) => {
            const selected = selectedIds.includes(clip.id);
            const isClipPlaying = playingClipId === clip.id;
            return (
              <Card
                key={clip.id}
                className={`overflow-hidden transition-colors ${
                  selected ? "border-lime-400/60" : "hover:border-violet-500/40"
                }`}
              >
                <div className="flex flex-col sm:flex-row">
                  {/* Real Playable Clip Preview */}
                  <div className="relative shrink-0">
                    <ClipCardPreview
                      clip={clip}
                      source={source}
                      isPlaying={isClipPlaying}
                      onTogglePlay={() =>
                        setPlayingClipId(isClipPlaying ? null : clip.id)
                      }
                    />
                    <button
                      type="button"
                      onClick={() => toggleSelect(clip.id)}
                      className="absolute top-3 left-3 z-10 rounded-lg bg-black/75 p-1.5 text-white hover:bg-black"
                      aria-label="Select clip for batch export"
                    >
                      {selected ? (
                        <CheckSquare className="h-4 w-4 text-lime-400" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-300" />
                      )}
                    </button>
                  </div>

                  {/* Details */}
                  <div className="flex-1 p-5 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="lime">Score {clip.score}/100</Badge>
                          <Badge variant="muted">
                            <Clock className="h-3 w-3" />
                            {formatTime(clip.startTime)}–{formatTime(clip.endTime)} ({clip.duration.toFixed(0)}s)
                          </Badge>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">#{clip.index}</span>
                      </div>

                      <h3 className="font-display text-base font-bold text-white leading-snug">
                        {clip.title}
                      </h3>

                      <p className="mt-1.5 text-xs text-cyan-300 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        {clip.reason}
                      </p>

                      <p className="mt-3 text-xs text-slate-400 line-clamp-3 leading-relaxed bg-black/30 rounded-xl p-2.5 border border-white/5">
                        “{clip.transcriptExcerpt}”
                      </p>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {clip.hashtags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[11px] text-violet-300 bg-violet-500/10 px-2 py-0.5 rounded-full"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/projects/${id}/clips/${clip.id}`}>
                          <Button size="sm">
                            <Edit3 className="h-3.5 w-3.5" />
                            Open in Clip Editor
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="lime"
                          disabled={exportClipMutation.isPending || batchExportMutation.isPending}
                          onClick={() => exportClipMutation.mutate(clip)}
                        >
                          <Download className="h-3.5 w-3.5" />
                          {exportClipMutation.isPending ? "Preparing MP4..." : "Export MP4"}
                        </Button>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={regenSingleMutation.isPending}
                        onClick={() => regenSingleMutation.mutate(clip.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Automatically generated platform post context directly below the clip */}
                <div className="border-t border-white/10 p-4 bg-[#0B0B13]">
                  <SocialPostBox
                    clipId={clip.id}
                    initialCaptions={clip.socialCaptions}
                    compact
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </StudioShell>
  );
}
