"use client";

import { useRef, useState } from "react";
import { Magnet, ZoomIn, ZoomOut } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { formatTime } from "@/lib/utils";
import type { Transcript, VideoAsset } from "@/types";
import { Button } from "@/components/ui/button";

export function EditorTimeline({
  video,
  transcript,
}: {
  video: VideoAsset | null;
  transcript: Transcript | null;
}) {
  const {
    edit,
    currentTime,
    timelineZoom,
    setCurrentTime,
    setClipRange,
    setSnapOptions,
    setTimelineZoom,
  } = useEditorStore();

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragMode, setDragMode] = useState<"playhead" | "start" | "end" | null>(null);

  if (!edit) return null;

  const totalDuration = Math.max(
    video?.duration || 120,
    edit.endTime + 10
  );
  const peaks = video?.waveformPeaks || Array.from({ length: 100 }, () => 0.45);
  const scenes = video?.sceneTimestamps || [];
  const silences = video?.silenceRanges || [];

  const snapTime = (rawTime: number): number => {
    let best = rawTime;
    const threshold = 1.1;

    if (edit.snapToSentence && transcript) {
      for (const seg of transcript.segments) {
        if (Math.abs(seg.start - rawTime) < threshold) best = seg.start;
        if (Math.abs(seg.end - rawTime) < threshold) best = seg.end;
      }
    }
    if (edit.snapToScene) {
      for (const sc of scenes) {
        if (Math.abs(sc - rawTime) < threshold) best = sc;
      }
    }
    if (edit.snapToSilence) {
      for (const sil of silences) {
        if (Math.abs(sil.end - rawTime) < threshold) best = sil.end;
      }
    }
    return Math.max(0, Math.min(totalDuration, Number(best.toFixed(2))));
  };

  const clientXToTime = (clientX: number): number => {
    if (!trackRef.current) return currentTime;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * totalDuration;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragMode) return;
    const raw = clientXToTime(e.clientX);
    if (dragMode === "playhead") {
      setCurrentTime(Math.max(0, Math.min(totalDuration, raw)));
    } else if (dragMode === "start") {
      const snapped = snapTime(raw);
      setClipRange(Math.min(snapped, edit.endTime - 3), edit.endTime);
    } else if (dragMode === "end") {
      const snapped = snapTime(raw);
      setClipRange(edit.startTime, Math.max(snapped, edit.startTime + 3));
    }
  };

  const startPct = (edit.startTime / totalDuration) * 100;
  const widthPct = ((edit.endTime - edit.startTime) / totalDuration) * 100;
  const playheadPct = (currentTime / totalDuration) * 100;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0F0F17] p-3 select-none">
      {/* Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2 border-b border-white/10 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-slate-400">
            In: <strong className="text-lime-400">{formatTime(edit.startTime, true)}</strong>
          </span>
          <span className="font-mono text-slate-400">
            Out: <strong className="text-cyan-300">{formatTime(edit.endTime, true)}</strong>
          </span>
          <span className="font-mono text-slate-400">
            Dur: <strong className="text-white">{(edit.endTime - edit.startTime).toFixed(1)}s</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSnapOptions({ snapToSentence: !edit.snapToSentence })}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium border ${
              edit.snapToSentence
                ? "border-violet-500/50 bg-violet-600/20 text-violet-200"
                : "border-white/10 text-slate-400"
            }`}
          >
            <Magnet className="h-3 w-3" />
            Sentence
          </button>
          <button
            type="button"
            onClick={() => setSnapOptions({ snapToScene: !edit.snapToScene })}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium border ${
              edit.snapToScene
                ? "border-cyan-500/50 bg-cyan-600/20 text-cyan-200"
                : "border-white/10 text-slate-400"
            }`}
          >
            <Magnet className="h-3 w-3" />
            Scene
          </button>
          <button
            type="button"
            onClick={() => setSnapOptions({ snapToSilence: !edit.snapToSilence })}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium border ${
              edit.snapToSilence
                ? "border-lime-500/50 bg-lime-600/20 text-lime-200"
                : "border-white/10 text-slate-400"
            }`}
          >
            <Magnet className="h-3 w-3" />
            Silence
          </button>

          <div className="flex items-center gap-1 ml-2">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => setTimelineZoom(timelineZoom - 0.25)}
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono text-[11px] text-slate-400 w-9 text-center">
              {timelineZoom.toFixed(1)}x
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => setTimelineZoom(timelineZoom + 0.25)}
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Scrollable Track Area */}
      <div className="overflow-x-auto pb-1">
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            setDragMode("playhead");
            setCurrentTime(clientXToTime(e.clientX));
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDragMode(null)}
          onPointerLeave={() => setDragMode(null)}
          style={{ width: `${Math.max(100, timelineZoom * 100)}%` }}
          className="relative h-24 rounded-xl bg-black/50 border border-white/10 cursor-crosshair overflow-hidden"
        >
          {/* Transcript Segment Pills */}
          <div className="absolute inset-x-0 top-1 h-5 flex">
            {transcript?.segments.map((seg) => {
              const left = (seg.start / totalDuration) * 100;
              const width = Math.max(0.6, ((seg.end - seg.start) / totalDuration) * 100);
              return (
                <div
                  key={seg.id}
                  title={seg.text}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  className="absolute top-0 bottom-0 rounded bg-white/[0.06] border border-white/10 px-1 text-[9px] text-slate-300 truncate leading-5"
                >
                  {seg.text}
                </div>
              );
            })}
          </div>

          {/* Silence Ranges */}
          {silences.map((sil, i) => (
            <div
              key={i}
              style={{
                left: `${(sil.start / totalDuration) * 100}%`,
                width: `${Math.max(0.4, ((sil.end - sil.start) / totalDuration) * 100)}%`,
              }}
              className="absolute top-7 bottom-2 bg-rose-500/20 border-x border-rose-500/40"
              title="Detected silence"
            />
          ))}

          {/* Waveform Bars */}
          <div className="absolute inset-x-0 top-7 bottom-2 flex items-center justify-between px-1 gap-[1px]">
            {peaks.map((peak, i) => (
              <div
                key={i}
                className="flex-1 rounded-full bg-violet-400/45"
                style={{ height: `${Math.max(12, peak * 85)}%` }}
              />
            ))}
          </div>

          {/* Scene Markers */}
          {scenes.map((sc, i) => (
            <div
              key={i}
              style={{ left: `${(sc / totalDuration) * 100}%` }}
              className="absolute top-0 bottom-0 w-[1px] bg-cyan-400/40"
              title={`Scene cut @ ${formatTime(sc)}`}
            />
          ))}

          {/* Selected Clip Range Box + Draggable Trim Handles */}
          <div
            style={{ left: `${startPct}%`, width: `${widthPct}%` }}
            className="absolute top-0 bottom-0 border-2 border-lime-400 bg-lime-400/10 rounded-lg"
          >
            {/* Start Handle */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragMode("start");
              }}
              className="absolute -left-2 top-0 bottom-0 w-3.5 cursor-ew-resize rounded-l bg-lime-400 flex items-center justify-center shadow"
              title="Drag to adjust start time"
            >
              <div className="h-5 w-0.5 bg-zinc-950 rounded-full" />
            </div>

            {/* End Handle */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragMode("end");
              }}
              className="absolute -right-2 top-0 bottom-0 w-3.5 cursor-ew-resize rounded-r bg-lime-400 flex items-center justify-center shadow"
              title="Drag to adjust end time"
            >
              <div className="h-5 w-0.5 bg-zinc-950 rounded-full" />
            </div>
          </div>

          {/* Playhead */}
          <div
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_#fff]"
          >
            <div className=" -ml-1.5 h-3 w-3 rounded-full bg-white" />
          </div>
        </div>
      </div>
    </div>
  );
}
