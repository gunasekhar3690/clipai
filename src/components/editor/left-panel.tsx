"use client";

import { useState } from "react";
import {
  Captions,
  Download,
  LayoutTemplate,
  Music,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Type,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { BUILTIN_MUSIC_TRACKS, EDITOR_TEMPLATES } from "@/lib/templates";
import { generateSrtContent, generateVttContent } from "@/lib/subtitles";
import { Button } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type {
  CaptionAnimation,
  CaptionPreset,
  TextOverlayItem,
  VisualEffectsSettings,
} from "@/types";

type LeftTab = "templates" | "captions" | "text" | "audio" | "effects";

export function EditorLeftPanel() {
  const [tab, setTab] = useState<LeftTab>("captions");
  const [transcribing, setTranscribing] = useState(false);
  const [autoCaptionMsg, setAutoCaptionMsg] = useState("");
  const {
    clip,
    edit,
    words,
    selectedOverlayId,
    applyTemplate,
    applyCaptionPreset,
    updateCaptions,
    updateWordText,
    setWords,
    addOverlay,
    updateOverlay,
    removeOverlay,
    setSelectedOverlayId,
    updateAudio,
    updateEffects,
  } = useEditorStore();

  if (!edit || !clip) return null;

  const runAutoCaptions = async (file?: File) => {
    setTranscribing(true);
    setAutoCaptionMsg("");
    try {
      let res: Response;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        res = await fetch(`/api/projects/${clip.projectId}/autocaptions`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/projects/${clip.projectId}/autocaptions`, {
          method: "POST",
        });
      }
      const data = (await res.json()) as {
        clips?: Array<{ id: string; words: typeof words }>;
        wordCount?: number;
        source?: string;
        note?: string;
        error?: string;
      };
      if (!res.ok) {
        setAutoCaptionMsg(data.error || "Auto-captioning failed.");
        return;
      }
      const updatedClip = data.clips?.find((c) => c.id === clip.id);
      if (updatedClip) {
        setWords(updatedClip.words);
      }
      if ((data.wordCount || 0) > 0) {
        setAutoCaptionMsg(
          `Synced ${data.wordCount} real spoken words (${data.source || "whisper"}).`
        );
      } else {
        setAutoCaptionMsg(
          data.note || "No spoken words detected. Upload a video/audio file directly to run Whisper."
        );
      }
    } catch {
      setAutoCaptionMsg("Failed to run Whisper auto-captions.");
    } finally {
      setTranscribing(false);
    }
  };

  const selectedOverlay = edit.overlays.find((o) => o.id === selectedOverlayId);

  const downloadSubtitle = (ext: "srt" | "vtt") => {
    const content =
      ext === "srt"
        ? generateSrtContent(words, edit.startTime, edit.endTime, edit.captions)
        : generateVttContent(words, edit.startTime, edit.endTime, edit.captions);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clip-${edit.clipId}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: LeftTab; label: string; icon: typeof Captions }> = [
    { id: "templates", label: "Templates", icon: LayoutTemplate },
    { id: "captions", label: "Captions", icon: Captions },
    { id: "text", label: "Text/Brand", icon: Type },
    { id: "audio", label: "Audio", icon: Music },
    { id: "effects", label: "Effects", icon: Wand2 },
  ];

  return (
    <div className="flex flex-col h-full rounded-2xl border border-white/10 bg-[#11111B] overflow-hidden">
      {/* Tab Bar */}
      <div className="grid grid-cols-5 border-b border-white/10 bg-black/30 p-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-semibold transition ${
                active
                  ? "bg-violet-600/25 text-white border border-violet-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {tab === "templates" && (
          <div className="space-y-3">
            <p className="text-slate-400">
              Apply a one-click creator template (aspect ratio, captions, safe zones, and grade).
            </p>
            <div className="space-y-2.5">
              {EDITOR_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={`w-full text-left rounded-xl border p-3 transition ${
                    edit.templateId === tpl.id
                      ? "border-lime-400/60 bg-lime-400/10"
                      : "border-white/10 bg-white/[0.03] hover:border-violet-500/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-white">{tpl.name}</span>
                    <Badge variant="muted" className="text-[10px]">
                      {tpl.aspectRatio}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "captions" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Auto-Captions (Whisper AI)</span>
              <Switch
                checked={edit.captions.enabled}
                onCheckedChange={(v) => updateCaptions({ enabled: v })}
                label="Enable captions"
              />
            </div>

            {/* Real Speech-to-Text Auto-Caption Controls */}
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-violet-200">
                  Speech-to-Text Auto-Captions
                </span>
                <Badge variant={words.length > 0 ? "lime" : "amber"} className="text-[10px]">
                  {words.length} words
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <Button
                  size="sm"
                  variant="cyan"
                  disabled={transcribing}
                  onClick={() => void runAutoCaptions()}
                >
                  <Sparkles className={`h-3.5 w-3.5 ${transcribing ? "animate-spin" : ""}`} />
                  {transcribing ? "Running Whisper AI..." : "Generate Auto-Captions"}
                </Button>
                <label className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer">
                  <UploadCloud className="h-3.5 w-3.5 text-lime-400" />
                  <span>Transcribe Uploaded Video/Audio</span>
                  <input
                    type="file"
                    accept="video/*,audio/*"
                    className="hidden"
                    disabled={transcribing}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void runAutoCaptions(f);
                    }}
                  />
                </label>
              </div>
              {autoCaptionMsg && (
                <p className="text-[11px] text-slate-200 leading-relaxed">{autoCaptionMsg}</p>
              )}
            </div>

            <div>
              <label className="text-slate-400 block mb-1.5">Caption Presets</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["tiktok", "podcast", "minimal", "bold", "neon", "karaoke"] as CaptionPreset[]).map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyCaptionPreset(preset)}
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold capitalize ${
                        edit.captions.preset === preset
                          ? "border-violet-500 bg-violet-600/25 text-white"
                          : "border-white/10 bg-white/[0.03] text-slate-300"
                      }`}
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Font Size</label>
                <Input
                  type="number"
                  min={18}
                  max={72}
                  value={edit.captions.fontSize}
                  onChange={(e) => updateCaptions({ fontSize: Number(e.target.value) || 36 })}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Words / Line</label>
                <Input
                  type="number"
                  min={1}
                  max={8}
                  value={edit.captions.maxWordsPerLine}
                  onChange={(e) =>
                    updateCaptions({ maxWordsPerLine: Math.max(1, Number(e.target.value) || 4) })
                  }
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-slate-400 block mb-1">Text</label>
                <input
                  type="color"
                  value={edit.captions.color}
                  onChange={(e) => updateCaptions({ color: e.target.value })}
                  className="h-8 w-full rounded bg-transparent cursor-pointer"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Highlight</label>
                <input
                  type="color"
                  value={edit.captions.highlightColor}
                  onChange={(e) => updateCaptions({ highlightColor: e.target.value })}
                  className="h-8 w-full rounded bg-transparent cursor-pointer"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Bg Color</label>
                <input
                  type="color"
                  value={edit.captions.backgroundColor}
                  onChange={(e) => updateCaptions({ backgroundColor: e.target.value })}
                  className="h-8 w-full rounded bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Animation</label>
                <select
                  value={edit.captions.animation}
                  onChange={(e) =>
                    updateCaptions({ animation: e.target.value as CaptionAnimation })
                  }
                  className="h-8 w-full rounded-lg border border-white/12 bg-black/50 px-2 text-xs text-white"
                >
                  <option value="pop">Pop Word</option>
                  <option value="karaoke-fill">Karaoke Fill</option>
                  <option value="slide-up">Slide Up</option>
                  <option value="bounce">Bounce</option>
                  <option value="fade">Fade</option>
                  <option value="none">None</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">
                  Vertical Pos ({edit.captions.positionY}%)
                </label>
                <input
                  type="range"
                  min={15}
                  max={88}
                  value={edit.captions.positionY}
                  onChange={(e) => updateCaptions({ positionY: Number(e.target.value) })}
                  className="w-full accent-violet-500 mt-2"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Uppercase captions</span>
              <Switch
                checked={edit.captions.uppercase}
                onCheckedChange={(v) => updateCaptions({ uppercase: v })}
                label="Uppercase captions"
              />
            </div>

            {/* Download SRT / VTT */}
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" onClick={() => downloadSubtitle("srt")}>
                <Download className="h-3.5 w-3.5" />
                Export SRT
              </Button>
              <Button size="sm" variant="secondary" onClick={() => downloadSubtitle("vtt")}>
                <Download className="h-3.5 w-3.5" />
                Export VTT
              </Button>
            </div>

            {/* Editable Word Transcript */}
            <div>
              <label className="text-slate-400 block mb-1.5">
                Editable Word Transcript (click any word)
              </label>
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-black/40 p-2.5 max-h-48 overflow-y-auto">
                {words
                  .filter((w) => w.end > edit.startTime && w.start < edit.endTime)
                  .map((w) => (
                    <input
                      key={w.id}
                      value={w.word}
                      onChange={(e) => updateWordText(w.id, e.target.value)}
                      style={{ width: `${Math.max(4, w.word.length + 1)}ch` }}
                      className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px] text-slate-200 focus:bg-violet-600/30 focus:outline-none"
                    />
                  ))}
              </div>
            </div>
          </div>
        )}

        {tab === "text" && (
          <div className="space-y-4">
            <p className="text-slate-400">
              Add titles, lower thirds, CTAs, watermarks, or retention progress bars. Drag on the preview canvas to position.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { type: "title", label: "Hook Title", text: "WATCH THIS SECRET" },
                  { type: "lower_third", label: "Lower Third", text: "Host • ClipForge Studio" },
                  { type: "cta", label: "CTA Badge", text: "FOLLOW FOR MORE" },
                  { type: "watermark", label: "Watermark", text: "@CLIPFORGE.AI" },
                  { type: "progress_bar", label: "Progress Bar", text: "Progress" },
                ] as Array<{ type: TextOverlayItem["type"]; label: string; text: string }>
              ).map((item) => (
                <Button
                  key={item.type}
                  size="sm"
                  variant="secondary"
                  className="justify-start"
                  onClick={() =>
                    addOverlay({
                      type: item.type,
                      text: item.text,
                      x: 50,
                      y: item.type === "progress_bar" ? 4 : item.type === "lower_third" ? 86 : 14,
                      fontSize: item.type === "title" ? 26 : 18,
                      fontFamily: "Space Grotesk",
                      color: item.type === "progress_bar" ? "#A3E635" : "#FFFFFF",
                      backgroundColor: item.type === "cta" ? "#7C3AED" : "#09090F",
                      opacity: 0.92,
                      startOffset: 0,
                      endOffset: Math.max(5, edit.endTime - edit.startTime),
                      animation: "pop",
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5 text-lime-400" />
                  {item.label}
                </Button>
              ))}
            </div>

            {/* Active Overlays List */}
            <div className="space-y-2">
              {edit.overlays.map((ov) => (
                <div
                  key={ov.id}
                  onClick={() => setSelectedOverlayId(ov.id)}
                  className={`rounded-xl border p-2.5 cursor-pointer ${
                    selectedOverlayId === ov.id
                      ? "border-violet-500 bg-violet-600/15"
                      : "border-white/10 bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <Badge variant="muted" className="text-[10px]">
                      {ov.type}
                    </Badge>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeOverlay(ov.id);
                      }}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Input
                    value={ov.text}
                    onChange={(e) => updateOverlay(ov.id, { text: e.target.value })}
                    className="h-8 text-xs mb-2"
                  />
                  {selectedOverlay?.id === ov.id && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="text-[10px] text-slate-400">Text Color</label>
                        <input
                          type="color"
                          value={ov.color}
                          onChange={(e) => updateOverlay(ov.id, { color: e.target.value })}
                          className="h-7 w-full rounded bg-transparent"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">Badge Bg</label>
                        <input
                          type="color"
                          value={ov.backgroundColor}
                          onChange={(e) =>
                            updateOverlay(ov.id, { backgroundColor: e.target.value })
                          }
                          className="h-7 w-full rounded bg-transparent"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <Button
              size="sm"
              variant="cyan"
              className="w-full"
              onClick={() =>
                addOverlay({
                  type: "watermark",
                  text: "CLIPFORGE STUDIO",
                  x: 80,
                  y: 8,
                  fontSize: 16,
                  fontFamily: "Space Grotesk",
                  color: "#A3E635",
                  backgroundColor: "#0A0A0F",
                  opacity: 0.8,
                  startOffset: 0,
                  endOffset: Math.max(5, edit.endTime - edit.startTime),
                  animation: "fade",
                })
              }
            >
              <Palette className="h-3.5 w-3.5" />
              Stamp Brand Kit Watermark
            </Button>
          </div>
        )}

        {tab === "audio" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Mute Original Audio</span>
              <Switch
                checked={edit.audio.muted}
                onCheckedChange={(v) => updateAudio({ muted: v })}
                label="Mute audio"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Original Voice Volume</span>
                <span>{edit.audio.originalVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                value={edit.audio.originalVolume}
                onChange={(e) => updateAudio({ originalVolume: Number(e.target.value) })}
                className="w-full accent-violet-500"
              />
            </div>

            <div>
              <label className="text-slate-300 block mb-1.5">Background Music Track</label>
              <select
                value={edit.audio.musicTrackId || "none"}
                onChange={(e) => {
                  const found = BUILTIN_MUSIC_TRACKS.find((t) => t.id === e.target.value);
                  updateAudio({
                    musicTrackId: e.target.value,
                    musicTrackName: found?.name || "No Background Music",
                    musicVolume: e.target.value === "none" ? 0 : Math.max(18, edit.audio.musicVolume),
                  });
                }}
                className="h-9 w-full rounded-xl border border-white/12 bg-black/50 px-2.5 text-xs text-white"
              >
                {BUILTIN_MUSIC_TRACKS.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name} {track.bpm ? `(${track.bpm} BPM)` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Music Volume</span>
                <span>{edit.audio.musicVolume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={edit.audio.musicVolume}
                onChange={(e) => updateAudio({ musicVolume: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="text-slate-300 block mb-1">Replace Audio With Custom File</label>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    updateAudio({
                      replacedAudioName: f.name,
                      replacedAudioUrl: URL.createObjectURL(f),
                    });
                  }
                }}
                className="block w-full text-[11px] text-slate-400 file:mr-2 file:rounded-lg file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:text-white"
              />
              {edit.audio.replacedAudioName && (
                <p className="mt-1 text-[11px] text-lime-400">
                  Replaced with: {edit.audio.replacedAudioName}
                </p>
              )}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/10">
              {[
                { label: "Duck music under speech", key: "duckMusicUnderSpeech" as const },
                { label: "Normalize loudness (-14 LUFS)", key: "normalizeLoudness" as const },
                { label: "AI noise reduction", key: "noiseReduction" as const },
                { label: "Loop background music", key: "musicLoop" as const },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between">
                  <span className="text-slate-300">{item.label}</span>
                  <Switch
                    checked={Boolean(edit.audio[item.key])}
                    onCheckedChange={(v) => updateAudio({ [item.key]: v })}
                    label={item.label}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "effects" && (
          <div className="space-y-4">
            <div>
              <label className="text-slate-400 block mb-1.5">Color Grade Preset</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  ["none", "cinematic", "vivid", "moody", "warm", "cool", "bw"] as Array<
                    VisualEffectsSettings["filterPreset"]
                  >
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateEffects({ filterPreset: preset })}
                    className={`rounded-lg border py-1.5 text-[11px] font-semibold capitalize ${
                      edit.effects.filterPreset === preset
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                        : "border-white/10 bg-white/[0.03] text-slate-300"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {[
              { label: "Brightness", key: "brightness" as const, min: 50, max: 150 },
              { label: "Contrast", key: "contrast" as const, min: 50, max: 150 },
              { label: "Saturation", key: "saturation" as const, min: 0, max: 200 },
              { label: "Vignette", key: "vignette" as const, min: 0, max: 100 },
              { label: "Blur", key: "blur" as const, min: 0, max: 12 },
            ].map((slider) => (
              <div key={slider.key}>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>{slider.label}</span>
                  <span>{edit.effects[slider.key]}</span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  value={edit.effects[slider.key]}
                  onChange={(e) =>
                    updateEffects({ [slider.key]: Number(e.target.value) })
                  }
                  className="w-full accent-violet-500"
                />
              </div>
            ))}

            <div>
              <label className="text-slate-400 block mb-1">Motion Effect</label>
              <select
                value={edit.effects.motionEffect}
                onChange={(e) =>
                  updateEffects({
                    motionEffect: e.target.value as VisualEffectsSettings["motionEffect"],
                  })
                }
                className="h-9 w-full rounded-xl border border-white/12 bg-black/50 px-2.5 text-xs text-white"
              >
                <option value="none">Static</option>
                <option value="zoom-in">Slow Zoom-In</option>
                <option value="zoom-out">Slow Zoom-Out</option>
                <option value="pan-left">Subtle Pan</option>
                <option value="subtle-shake">Handheld Energy</option>
              </select>
            </div>

            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() =>
                updateEffects({
                  brightness: 100,
                  contrast: 100,
                  saturation: 100,
                  exposure: 0,
                  vignette: 0,
                  blur: 0,
                  filterPreset: "none",
                  motionEffect: "none",
                })
              }
            >
              <Sparkles className="h-3.5 w-3.5" />
              Reset Visual Effects
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
