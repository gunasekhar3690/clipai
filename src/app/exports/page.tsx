"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  Download,
  FileCode2,
  Loader2,
  Play,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatBytes } from "@/lib/utils";
import { SocialPostBox } from "@/components/social/social-post-box";
import type { ExportArtifact, RenderJob, SocialPlatformKey, SocialPostCopy } from "@/types";

export default function ExportCenterPage() {
  const queryClient = useQueryClient();
  const [previewId, setPreviewId] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{
    renderJobs: RenderJob[];
    exports: ExportArtifact[];
    socialCaptionsByClipId?: Record<string, Record<SocialPlatformKey, SocialPostCopy>>;
  }>({
    queryKey: ["renders"],
    queryFn: async () => {
      const res = await fetch("/api/renders");
      if (!res.ok) throw new Error("Failed to load render queue");
      return res.json();
    },
    refetchInterval: 1500,
  });

  const retryMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const res = await fetch(`/api/renders/${jobId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry" }),
      });
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["renders"] });
    },
  });

  const deleteJobMutation = useMutation({
    mutationFn: async (jobId: string) => {
      const res = await fetch(`/api/renders/${jobId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete render job");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["renders"] });
    },
  });

  const clearJobsMutation = useMutation({
    mutationFn: async (params: { scope: "completed" | "all"; includeExports?: boolean }) => {
      const res = await fetch(
        `/api/renders?scope=${params.scope}&includeExports=${params.includeExports ? "1" : "0"}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed to clear render queue");
      return res.json();
    },
    onSuccess: () => {
      setPreviewId(null);
      void queryClient.invalidateQueries({ queryKey: ["renders"] });
    },
  });

  const deleteExportMutation = useMutation({
    mutationFn: async (exportId: string) => {
      const res = await fetch(`/api/exports/${exportId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete export");
      return res.json();
    },
    onSuccess: (_data, exportId) => {
      if (previewId === exportId) setPreviewId(null);
      void queryClient.invalidateQueries({ queryKey: ["renders"] });
    },
  });

  const clearAllExportsMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/exports", { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to clear exports");
      return res.json();
    },
    onSuccess: () => {
      setPreviewId(null);
      void queryClient.invalidateQueries({ queryKey: ["renders"] });
    },
  });

  const renderJobs = data?.renderJobs || [];
  const exportsList = data?.exports || [];
  const socialCaptionsByClipId = data?.socialCaptionsByClipId || {};

  return (
    <StudioShell
      title="Export Center & Render Queue"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {(renderJobs.length > 0 || exportsList.length > 0) && (
            <Button
              variant="destructive"
              size="sm"
              disabled={clearJobsMutation.isPending}
              onClick={() =>
                clearJobsMutation.mutate({ scope: "all", includeExports: true })
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Queue & Exports
            </Button>
          )}
          <Link href="/dashboard">
            <Button variant="secondary" size="sm">
              Back to Projects
            </Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Render Queue */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              Render Jobs ({renderJobs.length})
            </h2>
            {renderJobs.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={clearJobsMutation.isPending}
                onClick={() => clearJobsMutation.mutate({ scope: "completed" })}
              >
                <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                Clear Finished
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="h-40 rounded-2xl bg-white/[0.04] animate-pulse" />
          ) : renderJobs.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-400">
              No render jobs queued yet. Open any clip in the editor to export.
            </Card>
          ) : (
            renderJobs.map((job) => (
              <Card key={job.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-white text-sm truncate">
                      {job.clipTitle}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400">
                      {job.settings.format.toUpperCase()} • {job.settings.width}×
                      {job.settings.height} @ {job.settings.fps}fps
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge
                      variant={
                        job.status === "complete"
                          ? "lime"
                          : job.status === "failed" || job.status === "cancelled"
                            ? "rose"
                            : "cyan"
                      }
                    >
                      {job.status === "complete" && <CheckCircle2 className="h-3 w-3" />}
                      {(job.status === "processing" || job.status === "rendering") && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {job.status === "failed" && <XCircle className="h-3 w-3" />}
                      {job.status}
                    </Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label="Delete render job"
                      disabled={deleteJobMutation.isPending}
                      onClick={() => deleteJobMutation.mutate(job.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-400" />
                    </Button>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-lime-400 transition-all"
                    style={{ width: `${job.progress}%` }}
                  />
                </div>

                {job.ffmpegCommand && (
                  <details className="text-[11px] text-slate-400">
                    <summary className="cursor-pointer flex items-center gap-1.5 text-cyan-300">
                      <FileCode2 className="h-3.5 w-3.5" />
                      Inspect FFmpeg command
                    </summary>
                    <pre className="mt-2 rounded-xl bg-black/60 p-2.5 font-mono text-[10px] whitespace-pre-wrap break-all border border-white/10">
                      {job.ffmpegCommand}
                    </pre>
                  </details>
                )}

                {(job.status === "failed" || job.status === "cancelled") && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => retryMutation.mutate(job.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Render
                  </Button>
                )}
              </Card>
            ))
          )}
        </div>

        {/* Downloadable Exports */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              Downloadable Video & Caption Artifacts ({exportsList.length})
            </h2>
            {exportsList.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={clearAllExportsMutation.isPending}
                onClick={() => clearAllExportsMutation.mutate()}
              >
                <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                Clear All Exports
              </Button>
            )}
          </div>

          {exportsList.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-400">
              Completed exports will appear here with automatic 72-hour expiration cleanup.
            </Card>
          ) : (
            exportsList.map((exp) => {
              const isVideo =
                exp.format === "mp4_h264" ||
                exp.format === "mp4_h265" ||
                exp.format === "webm";
              const isExpanded = previewId === exp.id;

              return (
                <Card key={exp.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge
                          variant={isVideo ? "lime" : "default"}
                          className="uppercase text-[10px]"
                        >
                          {exp.format === "mp4_h264"
                            ? "MP4 H.264"
                            : exp.format === "mp4_h265"
                              ? "MP4 H.265"
                              : exp.format}
                        </Badge>
                        <span className="text-[11px] font-mono text-slate-400">
                          {exp.resolution} • {formatBytes(exp.fileSizeBytes)}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-white truncate">{exp.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Auto-expires {new Date(exp.expiresAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isVideo && (
                        <Button
                          size="sm"
                          variant="cyan"
                          onClick={() => setPreviewId(isExpanded ? null : exp.id)}
                        >
                          <Play className="h-3.5 w-3.5" />
                          {isExpanded ? "Hide Video" : "Play Video"}
                        </Button>
                      )}
                      <a href={exp.downloadUrl} download>
                        <Button size="sm" variant={isVideo ? "lime" : "secondary"}>
                          <Download className="h-3.5 w-3.5" />
                          {isVideo ? "Download Video" : "Download"}
                        </Button>
                      </a>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Delete export artifact"
                        disabled={deleteExportMutation.isPending}
                        onClick={() => deleteExportMutation.mutate(exp.id)}
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-rose-400" />
                      </Button>
                    </div>
                  </div>

                  {isVideo && exp.warning && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
                      <strong>Preview-Only Export:</strong> {exp.warning}
                    </div>
                  )}

                  {isVideo && isExpanded && (
                    <div className="rounded-xl overflow-hidden border border-white/15 bg-black">
                      <video
                        src={`${exp.downloadUrl}?preview=1`}
                        controls
                        autoPlay
                        playsInline
                        className="max-h-[420px] w-full object-contain bg-black"
                      />
                    </div>
                  )}

                  {isVideo && socialCaptionsByClipId[exp.clipId] && (
                    <SocialPostBox
                      clipId={exp.clipId}
                      initialCaptions={socialCaptionsByClipId[exp.clipId]}
                      compact
                    />
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </StudioShell>
  );
}
