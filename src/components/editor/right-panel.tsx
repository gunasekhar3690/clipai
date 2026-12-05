"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Crop,
  Download,
  FlipHorizontal,
  FlipVertical,
  Grid,
  Shield,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { buildRenderClipCommand } from "@/lib/ffmpeg/commands";
import { SocialPostBox } from "@/components/social/social-post-box";
import { Button } from "@/components/ui/button";
import { Input, Switch, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type {
  AspectRatio,
  BackgroundFillMode,
  ExportFormat,
  ExportSettings,
  PlatformTarget,
  ResolutionPreset,
} from "@/types";

type RightTab = "framing" | "ai" | "export";

export function EditorRightPanel({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<RightTab>("framing");
  const {
    clip,
    edit,
    title,
    description,
    hashtags,
    updateFraming,
    updateMetadata,
    setClipRange,
  } = useEditorStore();

  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    format: "mp4_h264",
    resolutionPreset: edit?.framing.resolutionPreset || "1080x1920",
    width: edit?.framing.customWidth || 1080,
    height: edit?.framing.customHeight || 1920,
    fps: 30,
    videoBitrateKbps: 6500,
    crf: 19,
    audioCodec: "aac",
    audioBitrateKbps: 192,
    burnCaptions: true,
    includeSrt: true,
    includeVtt: false,
    includeThumbnail: true,
  });
  const [rendering, setRendering] = useState(false);

  if (!clip || !edit) return null;

  const ffmpegPreview = buildRenderClipCommand({
    inputPath: "source.mp4",
    outputPath: `exports/${clip.id}.${exportSettings.format === "webm" ? "webm" : "mp4"}`,
    subtitleAssPath: exportSettings.burnCaptions ? `exports/${clip.id}.ass` : undefined,
    edit,
    exportSettings,
  });

  const queueExport = async () => {
    setRendering(true);
    try {
      // Save latest edits first
      await fetch(`/api/clips/${clip.id}/edit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edit, title, description, hashtags }),
      });

      const res = await fetch("/api/renders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clipIds: [clip.id],
          settings: {
            ...exportSettings,
            resolutionPreset: edit.framing.resolutionPreset,
            width: edit.framing.customWidth,
            height: edit.framing.customHeight,
          },
        }),
      });
      if (res.ok) {
        router.push("/exports");
      }
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="flex flex-col h-full rounded-2xl border border-white/10 bg-[#11111B] overflow-hidden">
      <div className="grid grid-cols-3 border-b border-white/10 bg-black/30 p-1">
        {[
          { id: "framing" as const, label: "Framing", icon: Crop },
          { id: "ai" as const, label: "AI & Meta", icon: Sparkles },
          { id: "export" as const, label: "Export", icon: Download },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-violet-600/25 text-white border border-violet-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {tab === "framing" && (
          <div className="space-y-4">
            {/* Exact Start / End */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-400 block mb-1">Start (sec)</label>
                <Input
                  type="number"
                  step={0.1}
                  value={edit.startTime}
                  onChange={(e) =>
                    setClipRange(Number(e.target.value) || 0, edit.endTime)
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">End (sec)</label>
                <Input
                  type="number"
                  step={0.1}
                  value={edit.endTime}
                  onChange={(e) =>
                    setClipRange(edit.startTime, Number(e.target.value) || edit.startTime + 5)
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            {/* Aspect Ratio */}
            <div>
              <label className="text-slate-400 block mb-1.5">Aspect Ratio</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(["9:16", "1:1", "4:5", "16:9"] as AspectRatio[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => updateFraming({ aspectRatio: r })}
                    className={`rounded-lg border py-1.5 font-mono text-[11px] font-bold ${
                      edit.framing.aspectRatio === r
                        ? "border-violet-500 bg-violet-600/25 text-white"
                        : "border-white/10 bg-white/[0.03] text-slate-300"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution Preset */}
            <div>
              <label className="text-slate-400 block mb-1">Frame Resolution</label>
              <select
                value={edit.framing.resolutionPreset}
                onChange={(e) =>
                  updateFraming({ resolutionPreset: e.target.value as ResolutionPreset })
                }
                className="h-9 w-full rounded-xl border border-white/12 bg-black/50 px-2.5 text-xs text-white"
              >
                <option value="1080x1920">1080×1920 (Full HD Vertical)</option>
                <option value="1080x1080">1080×1080 (Square)</option>
                <option value="1080x1350">1080×1350 (4:5 Portrait)</option>
                <option value="1920x1080">1920×1080 (Full HD Landscape)</option>
                <option value="720p">720p HD</option>
                <option value="4k">4K Ultra HD</option>
                <option value="custom">Custom Dimensions</option>
              </select>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Auto-center active speaker</span>
              <Switch
                checked={edit.framing.autoReframe}
                onCheckedChange={(v) => updateFraming({ autoReframe: v })}
                label="Auto reframe"
              />
            </div>

            {/* Pan / Zoom / Rotate */}
            {[
              { label: "Zoom", key: "zoom" as const, min: 0.6, max: 2.5, step: 0.05 },
              { label: "Pan X", key: "panX" as const, min: -40, max: 40, step: 1 },
              { label: "Pan Y", key: "panY" as const, min: -40, max: 40, step: 1 },
              { label: "Rotate (°)", key: "rotation" as const, min: -15, max: 15, step: 1 },
            ].map((ctrl) => (
              <div key={ctrl.key}>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>{ctrl.label}</span>
                  <span className="font-mono">{edit.framing[ctrl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={edit.framing[ctrl.key]}
                  onChange={(e) =>
                    updateFraming({ [ctrl.key]: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            ))}

            {/* Flip */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant={edit.framing.flipH ? "cyan" : "secondary"}
                onClick={() => updateFraming({ flipH: !edit.framing.flipH })}
              >
                <FlipHorizontal className="h-3.5 w-3.5" />
                Flip H
              </Button>
              <Button
                size="sm"
                variant={edit.framing.flipV ? "cyan" : "secondary"}
                onClick={() => updateFraming({ flipV: !edit.framing.flipV })}
              >
                <FlipVertical className="h-3.5 w-3.5" />
                Flip V
              </Button>
            </div>

            {/* Background Fill */}
            <div>
              <label className="text-slate-400 block mb-1">Background Treatment</label>
              <select
                value={edit.framing.backgroundMode}
                onChange={(e) =>
                  updateFraming({ backgroundMode: e.target.value as BackgroundFillMode })
                }
                className="h-9 w-full rounded-xl border border-white/12 bg-black/50 px-2.5 text-xs text-white"
              >
                <option value="blur">Blurred Video Fill</option>
                <option value="gradient">Studio Gradient</option>
                <option value="solid">Solid Color</option>
                <option value="transparent">Transparent Checker</option>
              </select>
            </div>

            {/* Safe zones & Grid */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-cyan-400" />
                  Platform Safe Zones
                </span>
                <Switch
                  checked={edit.framing.showSafeZones}
                  onCheckedChange={(v) => updateFraming({ showSafeZones: v })}
                  label="Safe zones"
                />
              </div>
              {edit.framing.showSafeZones && (
                <select
                  value={edit.framing.safeZonePlatform}
                  onChange={(e) =>
                    updateFraming({ safeZonePlatform: e.target.value as PlatformTarget })
                  }
                  className="h-8 w-full rounded-lg border border-white/12 bg-black/50 px-2 text-xs text-white"
                >
                  <option value="tiktok">TikTok Overlay Guide</option>
                  <option value="reels">Instagram Reels Guide</option>
                  <option value="shorts">YouTube Shorts Guide</option>
                  <option value="linkedin">LinkedIn Video Guide</option>
                </select>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Grid className="h-3.5 w-3.5 text-violet-400" />
                  Alignment Grid
                </span>
                <Switch
                  checked={edit.framing.showGrid}
                  onCheckedChange={(v) => updateFraming({ showGrid: v })}
                  label="Grid"
                />
              </div>
            </div>
          </div>
        )}

        {tab === "ai" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-lime-400/30 bg-lime-400/5 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-white">Viral Potential Score</span>
                <Badge variant="lime">{clip.score} / 100</Badge>
              </div>
              <p className="text-[11px] text-cyan-300 mb-3">{clip.reason}</p>
              <div className="space-y-1.5">
                {[
                  { label: "Hook Strength (0–3s)", val: clip.scoreBreakdown.hookStrength },
                  { label: "Clarity & Pacing", val: clip.scoreBreakdown.clarity },
                  { label: "Story Completeness", val: clip.scoreBreakdown.storyCompleteness },
                  { label: "Speaker Energy", val: clip.scoreBreakdown.speakerEnergy },
                  { label: "Shareability", val: clip.scoreBreakdown.shareability },
                ].map((metric) => (
                  <div key={metric.label}>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>{metric.label}</span>
                      <span className="text-white font-mono">{metric.val}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5">
                      <div
                        className="h-full bg-gradient-to-r from-violet-500 to-lime-400"
                        style={{ width: `${metric.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Clip Title</label>
              <Input
                value={title}
                onChange={(e) => updateMetadata({ title: e.target.value })}
                className="h-9 text-xs"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Social Description</label>
              <Textarea
                value={description}
                onChange={(e) => updateMetadata({ description: e.target.value })}
                className="text-xs min-h-[76px]"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Hashtags (comma separated)</label>
              <Input
                value={hashtags.join(", ")}
                onChange={(e) =>
                  updateMetadata({
                    hashtags: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="h-9 text-xs"
              />
            </div>

            <SocialPostBox
              clipId={clip.id}
              initialCaptions={clip.socialCaptions}
              compact
            />
          </div>
        )}

        {tab === "export" && (
          <div className="space-y-4">
            <div>
              <label className="text-slate-400 block mb-1">Container & Codec</label>
              <select
                value={exportSettings.format}
                onChange={(e) =>
                  setExportSettings((prev) => ({
                    ...prev,
                    format: e.target.value as ExportFormat,
                  }))
                }
                className="h-9 w-full rounded-xl border border-white/12 bg-black/50 px-2.5 text-xs text-white"
              >
                <option value="mp4_h264">MP4 (H.264 — Universal Social)</option>
                <option value="mp4_h265">MP4 (H.265 / HEVC)</option>
                <option value="webm">WebM (VP9 + Opus)</option>
                <option value="srt">SRT Captions Only</option>
                <option value="vtt">WebVTT Captions Only</option>
                <option value="thumbnail">Thumbnail Frame Only</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-400 block mb-1">Frame Rate</label>
                <select
                  value={exportSettings.fps}
                  onChange={(e) =>
                    setExportSettings((prev) => ({
                      ...prev,
                      fps: Number(e.target.value) as 24 | 30 | 60,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-white/12 bg-black/50 px-2 text-xs text-white"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">CRF Quality ({exportSettings.crf})</label>
                <input
                  type="range"
                  min={14}
                  max={28}
                  value={exportSettings.crf}
                  onChange={(e) =>
                    setExportSettings((prev) => ({ ...prev, crf: Number(e.target.value) }))
                  }
                  className="w-full accent-lime-400 mt-2"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/10">
              {[
                { label: "Burn-in stylized captions", key: "burnCaptions" as const },
                { label: "Include downloadable SRT file", key: "includeSrt" as const },
                { label: "Include downloadable VTT file", key: "includeVtt" as const },
                { label: "Generate thumbnail asset", key: "includeThumbnail" as const },
              ].map((opt) => (
                <div key={opt.key} className="flex items-center justify-between">
                  <span className="text-slate-300">{opt.label}</span>
                  <Switch
                    checked={exportSettings[opt.key]}
                    onCheckedChange={(v) =>
                      setExportSettings((prev) => ({ ...prev, [opt.key]: v }))
                    }
                    label={opt.label}
                  />
                </div>
              ))}
            </div>

            {/* FFmpeg Worker Command Preview */}
            <div className="rounded-xl border border-white/10 bg-black/60 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-cyan-300 mb-1">
                <Terminal className="h-3 w-3" />
                Worker FFmpeg Pipeline Command
              </div>
              <pre className="text-[10px] font-mono text-slate-400 whitespace-pre-wrap break-all max-h-24 overflow-y-auto">
                {ffmpegPreview}
              </pre>
            </div>

            <Button
              size="lg"
              variant="lime"
              className="w-full"
              disabled={rendering}
              onClick={queueExport}
            >
              <Download className="h-4 w-4" />
              {rendering ? "Queuing Render..." : "Render & Export Clip"}
            </Button>

            <p className="text-[11px] text-slate-500 text-center">
              Project ID: {projectId} • Renders run asynchronously in Export Center
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
