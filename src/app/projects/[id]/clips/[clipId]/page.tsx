"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Clapperboard,
  Download,
  Redo2,
  RefreshCw,
  Save,
  Undo2,
} from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { PreviewCanvas } from "@/components/editor/preview-canvas";
import { EditorTimeline } from "@/components/editor/timeline";
import { EditorLeftPanel } from "@/components/editor/left-panel";
import { EditorRightPanel } from "@/components/editor/right-panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Clip, Project, Transcript, VideoAsset } from "@/types";

interface ClipDetailResponse {
  clip: Clip;
  project: Project;
  video: VideoAsset | null;
  transcript: Transcript | null;
}

export default function ClipEditorPage() {
  const { id, clipId } = useParams<{ id: string; clipId: string }>();
  const router = useRouter();
  const [savedToast, setSavedToast] = useState(false);
  const [saveError, setSaveError] = useState("");

  const {
    edit,
    words,
    title,
    description,
    hashtags,
    dirty,
    past,
    future,
    isPlaying,
    currentTime,
    timelineZoom,
    initClip,
    setIsPlaying,
    setCurrentTime,
    setTimelineZoom,
    undo,
    redo,
    markSaved,
  } = useEditorStore();

  const { data, isLoading, refetch } = useQuery<ClipDetailResponse>({
    queryKey: ["clip-editor", clipId],
    queryFn: async () => {
      const res = await fetch(`/api/clips/${clipId}`);
      if (!res.ok) throw new Error("Failed to load clip");
      return res.json();
    },
  });

  useEffect(() => {
    if (data?.clip) {
      initClip(data.clip);
    }
  }, [data?.clip, initClip]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!edit) return;
      setSaveError("");
      const res = await fetch(`/api/clips/${clipId}/edit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edit, words, title, description, hashtags }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Save failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      markSaved();
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : "Save failed");
    },
  });

  const regenMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/clips/${clipId}/regenerate`, { method: "POST" });
      if (!res.ok) throw new Error("Regenerate failed");
      return res.json();
    },
    onSuccess: () => {
      void refetch();
    },
  });

  const handleSave = useCallback(() => {
    saveMutation.mutate();
  }, [saveMutation]);

  // Editor keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSave();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }

      if (isInput) return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying(!isPlaying);
      } else if (e.code === "ArrowLeft" && edit) {
        e.preventDefault();
        setCurrentTime(Math.max(edit.startTime, currentTime - 1 / 30));
      } else if (e.code === "ArrowRight" && edit) {
        e.preventDefault();
        setCurrentTime(Math.min(edit.endTime, currentTime + 1 / 30));
      } else if (e.key === "=" || e.key === "+") {
        setTimelineZoom(timelineZoom + 0.25);
      } else if (e.key === "-") {
        setTimelineZoom(timelineZoom - 0.25);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isPlaying,
    currentTime,
    edit,
    timelineZoom,
    handleSave,
    undo,
    redo,
    setIsPlaying,
    setCurrentTime,
    setTimelineZoom,
  ]);

  if (isLoading || !data || !edit) {
    return (
      <div className="min-h-screen bg-[#0A0A0F] flex items-center justify-center text-slate-400">
        Loading ClipForge Studio Editor...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#08080D] text-slate-100 flex flex-col">
      {/* Top Studio Bar */}
      <header className="h-14 border-b border-white/10 bg-[#0D0D15]/95 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href={`/projects/${id}`}>
            <Button size="sm" variant="ghost">
              <ArrowLeft className="h-4 w-4" />
              Clips
            </Button>
          </Link>
          <div className="h-5 w-[1px] bg-white/10 hidden sm:block" />
          <div className="hidden sm:flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-cyan-500">
            <Clapperboard className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-white truncate max-w-[260px]">
                {title || data.clip.title}
              </span>
              <Badge variant={dirty ? "amber" : "lime"} className="text-[10px]">
                {savedToast ? "Saved" : dirty ? "Unsaved" : "Synced"}
              </Badge>
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden md:block">
              {data.project.title} • Shortcuts: Space (Play), ←/→ (Frame), Ctrl+Z/Y, Ctrl+S
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="ghost"
            disabled={past.length === 0}
            onClick={undo}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={future.length === 0}
            onClick={redo}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="h-4 w-4" />
          </Button>

          <Button
            size="sm"
            variant="secondary"
            disabled={regenMutation.isPending}
            onClick={() => regenMutation.mutate()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${regenMutation.isPending ? "animate-spin" : ""}`}
            />
            <span className="hidden md:inline">AI Regenerate</span>
          </Button>

          <Button
            size="sm"
            variant="cyan"
            disabled={saveMutation.isPending}
            onClick={handleSave}
          >
            {savedToast ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {saveMutation.isPending ? "Saving..." : "Save"}
          </Button>

          <Button
            size="sm"
            variant="lime"
            onClick={async () => {
              try {
                await saveMutation.mutateAsync();
                const renderRes = await fetch("/api/renders", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    clipIds: [clipId],
                    settings: {
                      format: "mp4_h264",
                      resolutionPreset: edit.framing.resolutionPreset,
                      width: edit.framing.customWidth,
                      height: edit.framing.customHeight,
                      fps: 30,
                      videoBitrateKbps: 6500,
                      crf: 19,
                      audioCodec: "aac",
                      audioBitrateKbps: 192,
                      burnCaptions: edit.captions.enabled,
                      includeSrt: true,
                      includeVtt: true,
                      includeThumbnail: true,
                    },
                  }),
                });
                if (renderRes.ok) {
                  router.push("/exports");
                }
              } catch {
                // error banner handled by saveMutation.onError
              }
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Quick Export
          </Button>
        </div>
      </header>

      {saveError && (
        <div className="bg-rose-500/15 border-b border-rose-500/30 px-4 py-2 text-xs text-rose-200 flex items-center justify-between">
          <span>{saveError}</span>
          <button type="button" onClick={() => setSaveError("")} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Main 3-Column Desktop-First Editor Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
        {/* Left Tools Panel */}
        <div className="lg:col-span-3 lg:h-[calc(100vh-5.2rem)] overflow-hidden">
          <EditorLeftPanel />
        </div>

        {/* Center Preview & Timeline */}
        <div className="lg:col-span-6 flex flex-col gap-3 lg:h-[calc(100vh-5.2rem)] overflow-hidden">
          <div className="flex-1 min-h-[420px] rounded-2xl border border-white/10 bg-[#0E0E17] p-3 overflow-hidden">
            <PreviewCanvas project={data.project} video={data.video} />
          </div>
          <EditorTimeline video={data.video} transcript={data.transcript} />
        </div>

        {/* Right Framing / AI / Export Panel */}
        <div className="lg:col-span-3 lg:h-[calc(100vh-5.2rem)] overflow-hidden">
          <EditorRightPanel projectId={id} />
        </div>
      </div>
    </div>
  );
}
