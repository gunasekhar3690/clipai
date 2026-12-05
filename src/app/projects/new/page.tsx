"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Link2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Switch, Textarea } from "@/components/ui/input";
import type { AspectRatio, CaptionPreset, PlatformTarget } from "@/types";

function NewProjectFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get("url") || "";
  const initialClips = Number(searchParams.get("clips")) || 5;

  const [inputMode, setInputMode] = useState<"url" | "upload">(initialUrl ? "url" : "upload");
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState(initialUrl);
  const [uploadedFile, setUploadedFile] = useState<{
    fileName: string;
    playbackUrl: string;
    sizeBytes: number;
    duration?: number;
    width?: number;
    height?: number;
  } | null>(null);
  const [uploading, setUploading] = useState(false);

  const [clipCount, setClipCount] = useState(initialClips);
  const [customCount, setCustomCount] = useState(false);
  const [targetDuration, setTargetDuration] = useState(30);
  const [customTargetDuration, setCustomTargetDuration] = useState(false);
  const [customTargetDurationValue, setCustomTargetDurationValue] = useState("30");
  const [platform, setPlatform] = useState<PlatformTarget>("tiktok");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [language, setLanguage] = useState("auto");
  const [captionStyle, setCaptionStyle] = useState<CaptionPreset>("tiktok");
  const [autoReframe, setAutoReframe] = useState(true);
  const [removeSilences, setRemoveSilences] = useState(true);
  const [addIntroOutro, setAddIntroOutro] = useState(true);
  const [mixBackgroundMusic, setMixBackgroundMusic] = useState(true);
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [aiInstructions, setAiInstructions] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleFileSelect(file: File) {
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json()) as {
        fileName?: string;
        playbackUrl?: string;
        sizeBytes?: number;
        error?: string;
      };
      if (!res.ok || !data.playbackUrl) {
        throw new Error(data.error || "Upload failed");
      }
      // Probe real video duration & dimensions in-browser
      const meta = await new Promise<{ duration?: number; width?: number; height?: number }>((resolve) => {
        const tempUrl = URL.createObjectURL(file);
        const v = document.createElement("video");
        v.preload = "metadata";
        v.onloadedmetadata = () => {
          resolve({
            duration: Number.isFinite(v.duration) ? Math.round(v.duration) : undefined,
            width: v.videoWidth || undefined,
            height: v.videoHeight || undefined,
          });
          URL.revokeObjectURL(tempUrl);
        };
        v.onerror = () => {
          URL.revokeObjectURL(tempUrl);
          resolve({});
        };
        v.src = tempUrl;
      });

      setUploadedFile({
        fileName: data.fileName || file.name,
        playbackUrl: data.playbackUrl,
        sizeBytes: data.sizeBytes || file.size,
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
      });
      if (!title) {
        setTitle(file.name.replace(/\.[^.]+$/, ""));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleLoadSampleUpload() {
    setError("");
    setUploading(true);
    try {
      const res = await fetch("/api/upload/sample", { method: "POST" });
      const data = (await res.json()) as {
        fileName?: string;
        playbackUrl?: string;
        sizeBytes?: number;
        duration?: number;
        width?: number;
        height?: number;
        error?: string;
      };
      if (!res.ok || !data.playbackUrl) {
        throw new Error(data.error || "Failed to load sample video");
      }
      setUploadedFile({
        fileName: data.fileName || "clipforge-demo-upload.mp4",
        playbackUrl: data.playbackUrl,
        sizeBytes: data.sizeBytes || 0,
        duration: data.duration,
        width: data.width,
        height: data.height,
      });
      if (!title) {
        setTitle("Uploaded Voice Demo — ClipForge AI");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample video");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!rightsConfirmed) {
      setError("Please confirm you own or have rights to process this video.");
      return;
    }

    if (inputMode === "upload" && !uploadedFile) {
      setError("Please upload an MP4, MOV, or WebM video file first (or switch to Link mode).");
      return;
    }

    if (inputMode === "url" && !videoUrl.trim()) {
      setError("Please paste a valid video URL.");
      return;
    }

    setSubmitting(true);
    try {
      const finalTitle =
        title.trim() ||
        uploadedFile?.fileName.replace(/\.[^.]+$/, "") ||
        "AI Clipping Project";

      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalTitle,
          sourceType: inputMode === "upload" ? "upload" : "direct_url",
          sourceUrl: inputMode === "url" ? videoUrl.trim() : undefined,
          uploadedFileName: uploadedFile?.fileName,
          uploadedPlaybackUrl: uploadedFile?.playbackUrl,
          uploadedSizeBytes: uploadedFile?.sizeBytes,
          uploadedDuration: uploadedFile?.duration,
          uploadedWidth: uploadedFile?.width,
          uploadedHeight: uploadedFile?.height,
          rightsConfirmed,
          config: {
            clipCount,
            targetDuration,
            platform,
            aspectRatio,
            language,
            captionStyle,
            autoReframe,
            removeSilences,
            addIntroOutro,
            mixBackgroundMusic,
            allowOverlap,
            aiInstructions: aiInstructions.trim() || undefined,
          },
        }),
      });

      const data = (await res.json()) as { project?: { id: string }; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || "Failed to create project");
      }
      router.push(`/projects/${data.project.id}/processing`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Project creation failed");
      setSubmitting(false);
    }
  }

  return (
    <StudioShell
      title="Create New Clip Project"
    >
      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Video Intake */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-white">1. Video Source</h2>
              <div className="flex rounded-xl border border-white/10 bg-black/40 p-1">
                <button
                  type="button"
                  onClick={() => setInputMode("upload")}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    inputMode === "upload"
                      ? "bg-violet-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("url")}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    inputMode === "url"
                      ? "bg-violet-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Paste Video URL
                </button>
              </div>
            </div>

            <div className="mb-4">
              <label className="text-xs font-medium text-slate-300 mb-1.5 block">
                Project Name
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Episode 42 — SaaS Pricing Deep Dive"
              />
            </div>

            {inputMode === "upload" ? (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-black/30 p-8 text-center cursor-pointer hover:border-violet-500/60 transition-colors">
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileSelect(f);
                    }}
                  />
                  <UploadCloud className="h-10 w-10 text-violet-400 mb-3" />
                  {uploading ? (
                    <p className="text-sm font-semibold text-cyan-300">Uploading & validating video...</p>
                  ) : uploadedFile ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-center gap-2 text-lime-400 font-semibold text-sm">
                        <CheckCircle2 className="h-4 w-4" />
                        {uploadedFile.fileName}
                      </div>
                      <p className="text-xs text-slate-400">
                        {(uploadedFile.sizeBytes / (1024 * 1024)).toFixed(2)} MB • Ready for playback & AI analysis
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-white">
                        Drop MP4, MOV, or WebM video here, or click to browse
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Up to 2 GB • Plays natively inside the Clip Editor
                      </p>
                    </>
                  )}
                </label>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleLoadSampleUpload()}
                    className="text-cyan-300 hover:text-cyan-200 hover:underline font-medium"
                  >
                    Use sample local MP4 with spoken voice (12s)
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="text-xs font-medium text-slate-300 block">
                  Direct MP4/WebM URL, Google Drive, or Authorized Video Link
                </label>
                <Input
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://cdn.example.com/videos/podcast-episode.mp4"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoUrl("https://cdn.clipforge.ai/samples/founder-keynote.mp4");
                      if (!title) setTitle("Founder Keynote — Product Launch");
                    }}
                    className="text-xs text-cyan-300 hover:underline"
                  >
                    Use sample keynote URL
                  </button>
                </div>
              </div>
            )}

            {/* Legal & Rights Confirmation */}
            <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-white/20 bg-black accent-violet-600"
                />
                <div className="text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-white flex items-center gap-1.5 mb-0.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-lime-400" />
                    Content Rights & Ownership Confirmation
                  </span>
                  I confirm that I own this video or hold explicit license/permission to download,
                  transcribe, clip, and export derivative short videos.
                </div>
              </label>
            </div>
          </Card>

          {/* AI Prompt Steering */}
          <Card className="p-6">
            <div className="flex items-center gap-2 mb-3">
              <Wand2 className="h-4 w-4 text-violet-400" />
              <h2 className="font-display text-lg font-bold text-white">
                2. Custom AI Clip Instructions (Optional)
              </h2>
            </div>
            <Textarea
              value={aiInstructions}
              onChange={(e) => setAiInstructions(e.target.value)}
              placeholder='Examples: "Only clips about pricing", "Focus on beginner-friendly advice", "Avoid controversial topics", "Prioritize high-energy questions"'
            />
          </Card>
        </div>

        {/* Right column: Clipping Parameters */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">3. Clip Preferences</h2>
              <Badge variant="cyan">{Math.max(2, clipCount)} credits</Badge>
            </div>

            {/* Number of clips */}
            <div>
              <label className="text-xs font-medium text-slate-300 mb-2 block">
                Exact Number of Clips
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setCustomCount(false);
                      setClipCount(n);
                    }}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      !customCount && clipCount === n
                        ? "border-violet-500 bg-violet-600/25 text-white"
                        : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                    }`}
                  >
                    {n} clips
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCustomCount(true)}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    customCount
                      ? "border-violet-500 bg-violet-600/25 text-white"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                  }`}
                >
                  Custom
                </button>
              </div>
              {customCount && (
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={clipCount}
                  onChange={(e) => setClipCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  className="mt-2"
                />
              )}
            </div>

            {/* Target Duration */}
            <div>
              <label className="text-xs font-medium text-slate-300 mb-2 block">
                Target Clip Duration
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 45, 60, 90, 120, 180].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setCustomTargetDuration(false);
                      setTargetDuration(sec);
                      setCustomTargetDurationValue(String(sec));
                    }}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      !customTargetDuration && targetDuration === sec
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                        : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setCustomTargetDuration(true);
                    setCustomTargetDurationValue(String(targetDuration));
                  }}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    customTargetDuration
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                  }`}
                >
                  Custom
                </button>
              </div>
              {customTargetDuration && (
                <div className="mt-2">
                  <label htmlFor="custom-target-duration" className="mb-1.5 block text-xs text-slate-400">
                    Custom duration (10–180 seconds)
                  </label>
                  <Input
                    id="custom-target-duration"
                    type="number"
                    min={10}
                    max={180}
                    step={1}
                    required
                    value={customTargetDurationValue}
                    onChange={(e) => {
                      const value = e.target.value;
                      setCustomTargetDurationValue(value);
                      const seconds = Number(value);
                      if (value && Number.isFinite(seconds)) {
                        setTargetDuration(Math.max(10, Math.min(180, Math.round(seconds))));
                      }
                    }}
                    onBlur={() => {
                      const seconds = Number(customTargetDurationValue);
                      const normalized = Number.isFinite(seconds)
                        ? Math.max(10, Math.min(180, Math.round(seconds)))
                        : 30;
                      setTargetDuration(normalized);
                      setCustomTargetDurationValue(String(normalized));
                    }}
                  />
                </div>
              )}
            </div>

            {/* Platform & Aspect Ratio */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-300 mb-1.5 block">
                  Output Platform
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as PlatformTarget)}
                  className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
                >
                  <option value="tiktok">TikTok</option>
                  <option value="reels">Instagram Reels</option>
                  <option value="shorts">YouTube Shorts</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="x">X (Twitter)</option>
                  <option value="youtube">YouTube</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 mb-1.5 block">
                  Aspect Ratio
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
                >
                  <option value="9:16">9:16 Vertical</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="4:5">4:5 Portrait</option>
                  <option value="16:9">16:9 Landscape</option>
                </select>
              </div>
            </div>

            {/* Language & Caption Style */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-300 mb-1.5 block">
                  Source Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="en">English</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                  <option value="de">German</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 mb-1.5 block">
                  Caption Style
                </label>
                <select
                  value={captionStyle}
                  onChange={(e) => setCaptionStyle(e.target.value as CaptionPreset)}
                  className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
                >
                  <option value="tiktok">TikTok Pop</option>
                  <option value="podcast">Podcast Clean</option>
                  <option value="bold">Bold Kinetic</option>
                  <option value="neon">Neon Glow</option>
                  <option value="karaoke">Karaoke Fill</option>
                  <option value="minimal">Minimal</option>
                </select>
              </div>
            </div>

            {/* Automation Toggles */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              {[
                { label: "Auto-reframe to active speaker", val: autoReframe, set: setAutoReframe },
                { label: "Detect & remove dead silences", val: removeSilences, set: setRemoveSilences },
                { label: "Add progress bar & intro/outro", val: addIntroOutro, set: setAddIntroOutro },
                { label: "Mix & duck background music", val: mixBackgroundMusic, set: setMixBackgroundMusic },
                { label: "Allow overlapping clip segments", val: allowOverlap, set: setAllowOverlap },
              ].map((toggle) => (
                <div key={toggle.label} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{toggle.label}</span>
                  <Switch checked={toggle.val} onCheckedChange={toggle.set} label={toggle.label} />
                </div>
              ))}
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={submitting || uploading}>
              <Sparkles className="h-4 w-4" />
              {submitting ? "Launching AI Pipeline..." : `Generate ${clipCount} AI Clips`}
            </Button>
          </Card>
        </div>
      </form>
    </StudioShell>
  );
}

export default function NewProjectPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0A0A0F]" />}>
      <NewProjectFormInner />
    </Suspense>
  );
}
