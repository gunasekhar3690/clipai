"use client";

import { BookOpen, Keyboard, Layers, ShieldAlert, Terminal } from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Card } from "@/components/ui/card";

export default function DocsPage() {
  return (
    <StudioShell
      title="Help, Architecture & Documentation"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Keyboard className="h-5 w-5 text-violet-400" />
            Clip Editor Keyboard Shortcuts
          </div>
          <div className="space-y-2 text-xs">
            {[
              ["Space", "Play / Pause preview"],
              ["Arrow Left / Right", "Step backward / forward 1 frame (1/30s)"],
              ["Ctrl/Cmd + Z", "Undo last edit"],
              ["Ctrl/Cmd + Y / Shift+Z", "Redo edit"],
              ["Ctrl/Cmd + S", "Save clip edits to project"],
              ["+ / -", "Zoom timeline in / out"],
            ].map(([key, desc]) => (
              <div
                key={key}
                className="flex items-center justify-between rounded-xl bg-black/40 px-3 py-2 border border-white/8"
              >
                <span className="text-slate-300">{desc}</span>
                <kbd className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-lime-300">
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Layers className="h-5 w-5 text-cyan-400" />
            16-Job Hybrid Worker Pipeline
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Heavy media operations never block HTTP routes. Background workers execute
            idempotent jobs with retry and cancellation support:
          </p>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
            {[
              "ingest_video",
              "download_video",
              "probe_metadata",
              "extract_audio",
              "transcribe_audio",
              "detect_scenes",
              "detect_faces_speakers",
              "analyze_transcript",
              "generate_clip_candidates",
              "rank_and_select_clips",
              "generate_titles_metadata",
              "create_thumbnails",
              "render_clip",
              "generate_captions",
              "export_clip",
              "cleanup_expired_files",
            ].map((job) => (
              <span
                key={job}
                className="rounded-lg bg-white/[0.05] border border-white/10 px-2 py-1 text-cyan-200"
              >
                {job}
              </span>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Terminal className="h-5 w-5 text-lime-400" />
            Core REST API Endpoints
          </div>
          <ul className="space-y-1.5 text-xs font-mono text-slate-300">
            <li>POST /api/upload — Upload MP4/MOV/WebM</li>
            <li>POST /api/projects — Create project & launch pipeline</li>
            <li>GET  /api/projects/:id/status — Poll 12-stage progress</li>
            <li>POST /api/projects/:id/clips/generate — Regenerate clip set</li>
            <li>PATCH /api/clips/:id/edit — Save non-destructive edits</li>
            <li>POST /api/renders — Queue single or batch FFmpeg renders</li>
            <li>GET  /api/exports/:id/download — Download export artifact</li>
          </ul>
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            Legal & Content Policy
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            ClipForge AI does not assume permission to download or process copyrighted
            third-party content. Users must own the submitted video or hold explicit
            rights/authorization, respect platform rate limits and terms of service, and
            can permanently delete any project, source video, transcript, or export at
            any time.
          </p>
          <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
            <BookOpen className="h-4 w-4 text-violet-400" />
            See <code className="text-white">README.md</code> and <code className="text-white">ROADMAP.md</code> for deployment and scaling instructions.
          </div>
        </Card>
      </div>
    </StudioShell>
  );
}
