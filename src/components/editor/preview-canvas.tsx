"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { groupWordsIntoCues } from "@/lib/subtitles";
import {
  estimateExportSizeBytes,
  formatBytes,
  formatTime,
  getAspectRatioDimensions,
} from "@/lib/utils";
import { resolveVideoSource } from "@/lib/video-source";
import { YouTubeClipPlayer } from "@/components/video/youtube-player";
import type { Project, VideoAsset } from "@/types";
import { Button } from "@/components/ui/button";

export function PreviewCanvas({
  project,
  video,
}: {
  project?: Project | null;
  video: VideoAsset | null;
}) {
  const {
    edit,
    words,
    currentTime,
    isPlaying,
    loopRegion,
    selectedOverlayId,
    setCurrentTime,
    setIsPlaying,
    setLoopRegion,
    setSelectedOverlayId,
    updateOverlay,
    updateAudio,
  } = useEditorStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number }>({
    width: 260,
    height: 460,
  });

  const source = useMemo(() => resolveVideoSource(project, video), [project, video]);
  const hasHtml5Video = source.kind === "html5" && Boolean(source.playbackUrl);
  const isYouTube = source.kind === "youtube" && Boolean(source.youtubeId);

  const ratio = getAspectRatioDimensions(edit?.framing.aspectRatio || "9:16");

  // Compute exact pixel dimensions that fit cleanly inside the available center viewport
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const computeSize = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(200, rect.width - 16);
      const availH = Math.max(260, rect.height - 8);
      const targetRatio = ratio.w / ratio.h;

      let width = availH * targetRatio;
      let height = availH;
      if (width > availW) {
        width = availW;
        height = availW / targetRatio;
      }
      setBoxSize({
        width: Math.round(width),
        height: Math.round(height),
      });
    };

    computeSize();
    const ro = new ResizeObserver(computeSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio.w, ratio.h]);

  // Sync HTML5 video element when uploaded/direct video exists
  useEffect(() => {
    if (!hasHtml5Video || !edit) return;
    const syncEl = (el: HTMLVideoElement | null, forceMute: boolean) => {
      if (!el) return;
      if (Math.abs(el.currentTime - currentTime) > 0.25) {
        el.currentTime = currentTime;
      }
      el.muted = forceMute || edit.audio.muted;
      if (!forceMute) {
        el.volume = Math.min(1, edit.audio.originalVolume / 100);
      }
      if (isPlaying && el.paused) {
        void el.play().catch(() => {});
      } else if (!isPlaying && !el.paused) {
        el.pause();
      }
    };

    syncEl(videoRef.current, false);
    syncEl(bgVideoRef.current, true);
  }, [currentTime, isPlaying, hasHtml5Video, edit]);

  // 60 FPS playback loop for demo/HTML5 sources (YouTube player reports its own clock via onTimeUpdate)
  useEffect(() => {
    if (!isPlaying || !edit || isYouTube) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const state = useEditorStore.getState();
      if (!state.edit || !state.isPlaying) return;

      const el = videoRef.current;
      let next =
        hasHtml5Video && el && !el.paused
          ? el.currentTime
          : state.currentTime + dt;

      if (next >= state.edit.endTime) {
        if (state.loopRegion) {
          next = state.edit.startTime;
          if (el) el.currentTime = next;
          if (bgVideoRef.current) bgVideoRef.current.currentTime = next;
        } else {
          next = state.edit.endTime;
          state.setIsPlaying(false);
        }
      }
      state.setCurrentTime(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, edit, hasHtml5Video, isYouTube]);

  const cues = useMemo(() => {
    if (!edit) return [];
    return groupWordsIntoCues(
      words,
      edit.startTime,
      edit.endTime,
      edit.captions.maxWordsPerLine,
      edit.captions.uppercase
    );
  }, [words, edit]);

  if (!edit) return null;

  const relTime = Math.max(0, currentTime - edit.startTime);
  const clipDuration = Math.max(1, edit.endTime - edit.startTime);
  const activeCue = cues.find((c) => relTime >= c.start && relTime <= c.end) || cues[0];

  const filterString = [
    `brightness(${edit.effects.brightness + edit.effects.exposure * 0.6}%)`,
    `contrast(${edit.effects.contrast}%)`,
    `saturate(${edit.effects.saturation}%)`,
    edit.effects.blur > 0 ? `blur(${edit.effects.blur}px)` : "",
    edit.effects.filterPreset === "bw" ? "grayscale(100%)" : "",
    edit.effects.filterPreset === "warm" ? "sepia(22%)" : "",
    edit.effects.filterPreset === "cool" ? "hue-rotate(12deg)" : "",
    edit.effects.filterPreset === "cinematic" ? "contrast(112%) saturate(92%)" : "",
    edit.effects.filterPreset === "vivid" ? "saturate(132%) contrast(108%)" : "",
    edit.effects.filterPreset === "moody" ? "brightness(90%) contrast(115%)" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const estimatedBytes = estimateExportSizeBytes(clipDuration, 6500, 192);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));
    updateOverlay(draggingId, { x: Math.round(x), y: Math.round(y) });
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      void stageRef.current.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const motionScale =
    edit.effects.motionEffect === "zoom-in"
      ? 1 + (relTime / clipDuration) * 0.08
      : edit.effects.motionEffect === "zoom-out"
        ? 1.08 - (relTime / clipDuration) * 0.08
        : 1;

  // For 16:9 YouTube embeds cropped into 9:16, compute a cover scale so the video fills the portrait frame cleanly
  const youtubeAspectScale =
    edit.framing.aspectRatio === "9:16"
      ? 1.85
      : edit.framing.aspectRatio === "4:5"
        ? 1.45
        : edit.framing.aspectRatio === "1:1"
          ? 1.35
          : 1;

  const frameStyle = {
    transform: `translate(${edit.framing.panX}%, ${edit.framing.panY}%) scale(${
      edit.framing.zoom * motionScale * (isYouTube ? youtubeAspectScale : 1)
    }) rotate(${edit.framing.rotation}deg) scaleX(${edit.framing.flipH ? -1 : 1}) scaleY(${
      edit.framing.flipV ? -1 : 1
    })`,
    filter: filterString,
  };

  return (
    <div className="flex flex-col justify-between gap-2.5 h-full min-h-[420px]">
      {/* Top Info Pill */}
      <div className="flex flex-wrap items-center justify-between w-full text-[11px] text-slate-400 px-1 shrink-0">
        <div className="flex items-center gap-2 font-mono">
          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-slate-200">
            {edit.framing.customWidth}×{edit.framing.customHeight}
          </span>
          <span>30 FPS</span>
          <span>• {clipDuration.toFixed(1)}s</span>
          <span className="text-cyan-300">~{formatBytes(estimatedBytes)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-violet-300 font-semibold">
            {isYouTube ? "YouTube Video" : hasHtml5Video ? "Uploaded Video" : "Studio Preview"}
          </span>
          <span className="uppercase font-mono text-cyan-300">
            {edit.framing.safeZonePlatform} Safe Zone
          </span>
        </div>
      </div>

      {/* Preview Frame Stage Container (ResizeObserver sets exact pixel dimensions) */}
      <div
        ref={wrapperRef}
        className="flex-1 w-full min-h-[300px] flex items-center justify-center overflow-hidden"
      >
        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingId(null)}
          onPointerLeave={() => setDraggingId(null)}
          style={{
            width: `${boxSize.width}px`,
            height: `${boxSize.height}px`,
          }}
          className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl shadow-black/70 select-none bg-black shrink-0"
        >
          {/* Background Fill Layer */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{
              background:
                edit.framing.backgroundMode === "solid"
                  ? edit.framing.backgroundColor
                  : edit.framing.backgroundMode === "gradient"
                    ? edit.framing.backgroundGradient
                    : edit.framing.backgroundMode === "transparent"
                      ? "repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%) 50% / 16px 16px"
                      : "#09090F",
            }}
          >
            {edit.framing.backgroundMode === "blur" && hasHtml5Video && (
              <video
                ref={bgVideoRef}
                src={source.playbackUrl}
                muted
                playsInline
                className="h-full w-full object-cover scale-110 opacity-60"
                style={{
                  filter: `blur(${Math.max(10, edit.framing.backgroundBlurAmount)}px)`,
                }}
              />
            )}
            {edit.framing.backgroundMode === "blur" && isYouTube && source.thumbnailUrl && (
              <img
                src={source.thumbnailUrl}
                alt="Blurred background fill"
                className="h-full w-full object-cover scale-125 opacity-50"
                style={{
                  filter: `blur(${Math.max(12, edit.framing.backgroundBlurAmount)}px)`,
                }}
              />
            )}
          </div>

          {/* Main Video Layer (YouTube / HTML5 Video / Studio Demo) */}
          <div
            className="absolute inset-0 flex items-center justify-center transition-transform duration-75"
            style={frameStyle}
          >
            {isYouTube && source.youtubeId ? (
              <div className="w-full aspect-video">
                <YouTubeClipPlayer
                  videoId={source.youtubeId}
                  startTime={edit.startTime}
                  endTime={edit.endTime}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  muted={edit.audio.muted}
                  volume={edit.audio.originalVolume}
                  loop={loopRegion}
                  onTimeUpdate={(t) => setCurrentTime(t)}
                  onPlayingChange={(playing) => setIsPlaying(playing)}
                />
              </div>
            ) : hasHtml5Video ? (
              <video
                ref={videoRef}
                src={source.playbackUrl}
                playsInline
                preload="auto"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="relative h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900/90 via-[#121223] to-violet-950/60 p-6">
                <div className="relative flex items-center justify-center">
                  <div
                    className="absolute rounded-full border border-cyan-400/30 transition-transform"
                    style={{
                      width: `${120 + Math.sin(currentTime * 6) * 14}px`,
                      height: `${120 + Math.sin(currentTime * 6) * 14}px`,
                    }}
                  />
                  <div className="h-20 w-20 rounded-full bg-gradient-to-tr from-violet-600 via-indigo-500 to-cyan-400 p-[2px] shadow-xl shadow-violet-600/30">
                    <div className="h-full w-full rounded-full bg-[#0E0E17] flex items-center justify-center">
                      <span className="font-display text-xl font-bold text-white">AI</span>
                    </div>
                  </div>
                </div>
                <p className="mt-4 text-[10px] font-mono uppercase tracking-widest text-slate-400 text-center">
                  Demo Audio/Caption Canvas • {formatTime(currentTime, true)}
                </p>
              </div>
            )}
          </div>

          {/* Vignette */}
          {edit.effects.vignette > 0 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle, transparent 48%, rgba(0,0,0,${
                  edit.effects.vignette / 100
                }) 100%)`,
              }}
            />
          )}

          {/* Alignment Grid */}
          {edit.framing.showGrid && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/15" />
              ))}
            </div>
          )}

          {/* Platform Safe-Area Guides */}
          {edit.framing.showSafeZones && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-x-3 top-10 bottom-20 rounded-xl border border-dashed border-cyan-400/45" />
              <div className="absolute right-2 bottom-20 flex flex-col gap-2 opacity-45">
                <div className="h-6 w-6 rounded-full bg-white/30" />
                <div className="h-6 w-6 rounded-full bg-white/30" />
                <div className="h-6 w-6 rounded-full bg-white/30" />
              </div>
            </div>
          )}

          {/* Draggable Text & Branding Overlays */}
          {edit.overlays.map((ov) => {
            if (relTime < ov.startOffset || relTime > ov.endOffset) return null;
            if (ov.type === "progress_bar") {
              const pct = Math.min(100, (relTime / clipDuration) * 100);
              return (
                <div
                  key={ov.id}
                  onClick={() => setSelectedOverlayId(ov.id)}
                  style={{ top: `${ov.y}%`, opacity: ov.opacity }}
                  className="absolute inset-x-3 h-1.5 rounded-full bg-white/20 overflow-hidden cursor-pointer z-20"
                >
                  <div
                    className="h-full transition-all duration-75"
                    style={{ width: `${pct}%`, backgroundColor: ov.color }}
                  />
                </div>
              );
            }

            const isSelected = selectedOverlayId === ov.id;
            return (
              <div
                key={ov.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedOverlayId(ov.id);
                  setDraggingId(ov.id);
                }}
                style={{
                  left: `${ov.x}%`,
                  top: `${ov.y}%`,
                  transform: "translate(-50%, -50%)",
                  fontSize: `${Math.max(11, Math.round(ov.fontSize * 0.55))}px`,
                  fontFamily: ov.fontFamily,
                  color: ov.color,
                  backgroundColor: ov.backgroundColor,
                  opacity: ov.opacity,
                }}
                className={`absolute z-20 cursor-move rounded-lg px-2.5 py-1 font-bold text-center shadow-lg max-w-[85%] ${
                  isSelected ? "ring-2 ring-lime-400" : ""
                }`}
              >
                {ov.text}
              </div>
            );
          })}

          {/* Live Animated Word-Level Captions */}
          {edit.captions.enabled && activeCue && (
            <div
              style={{
                top: `${edit.captions.positionY}%`,
                transform: "translate(-50%, -50%)",
                opacity: edit.captions.opacity,
              }}
              className="pointer-events-none absolute left-1/2 z-20 w-[88%] text-center"
            >
              <div
                className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-xl px-3 py-1.5"
                style={{
                  backgroundColor:
                    edit.captions.backgroundOpacity > 0
                      ? `${edit.captions.backgroundColor}${Math.round(
                          edit.captions.backgroundOpacity * 255
                        )
                          .toString(16)
                          .padStart(2, "0")}`
                      : "transparent",
                  fontFamily: edit.captions.fontFamily,
                  fontWeight: edit.captions.fontWeight,
                  fontSize: `${Math.max(13, Math.round(edit.captions.fontSize * 0.45))}px`,
                  textShadow: `0 2px ${edit.captions.shadowBlur}px ${edit.captions.shadowColor}`,
                }}
              >
                {activeCue.words.map((w) => {
                  const wordRelStart = w.start - edit.startTime;
                  const wordRelEnd = w.end - edit.startTime;
                  const isActiveWord = relTime >= wordRelStart && relTime <= wordRelEnd;
                  const isSpoken = relTime >= wordRelStart;
                  const display = edit.captions.uppercase
                    ? w.word.toUpperCase()
                    : w.word;

                  return (
                    <span
                      key={w.id}
                      style={{
                        color:
                          isActiveWord ||
                          (edit.captions.animation === "karaoke-fill" && isSpoken)
                            ? edit.captions.highlightColor
                            : edit.captions.color,
                        transform:
                          isActiveWord && edit.captions.animation === "pop"
                            ? "scale(1.12)"
                            : "scale(1)",
                        WebkitTextStroke:
                          edit.captions.outlineWidth > 0
                            ? `${Math.max(0.5, edit.captions.outlineWidth * 0.35)}px ${edit.captions.outlineColor}`
                            : undefined,
                      }}
                      className="inline-block transition-transform duration-75"
                    >
                      {display}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-[#12121D] px-4 py-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <Button
            size="icon"
            variant="ghost"
            title="Step back 1 frame"
            onClick={() =>
              setCurrentTime(Math.max(edit.startTime, currentTime - 1 / 30))
            }
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            onClick={() => setIsPlaying(!isPlaying)}
            title={isPlaying ? "Pause (Space)" : "Play (Space)"}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            title="Step forward 1 frame"
            onClick={() =>
              setCurrentTime(Math.min(edit.endTime, currentTime + 1 / 30))
            }
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="font-mono text-xs text-slate-200">
          <span className="text-lime-400 font-semibold">{formatTime(relTime, true)}</span>
          <span className="text-slate-500"> / {formatTime(clipDuration, true)}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="icon"
            variant={loopRegion ? "cyan" : "ghost"}
            title="Loop clip region"
            onClick={() => setLoopRegion(!loopRegion)}
          >
            <Repeat className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            title={edit.audio.muted ? "Unmute" : "Mute"}
            onClick={() => updateAudio({ muted: !edit.audio.muted })}
          >
            {edit.audio.muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            title="Fullscreen preview"
            onClick={toggleFullscreen}
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
