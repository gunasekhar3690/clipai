"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Clock,
  Coins,
  Download,
  Film,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
} from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatTime } from "@/lib/utils";
import type { Project, User } from "@/types";

interface DashboardResponse {
  user: User;
  projects: Array<Project & { generatedClipCount: number; videoDuration: number }>;
  stats: {
    totalProjects: number;
    totalClips: number;
    totalExports: number;
    credits: number;
  };
}

export default function DashboardPage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<DashboardResponse>({
    queryKey: ["projects"],
    queryFn: async () => {
      const res = await fetch("/api/projects");
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
    refetchInterval: 4000,
  });

  const deleteMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete project");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  const stats = data?.stats;
  const projects = data?.projects || [];

  return (
    <StudioShell
      title="Creator Studio Dashboard"
      actions={
        <Link href="/projects/new">
          <Button>
            <Plus className="h-4 w-4" />
            New Clip Project
          </Button>
        </Link>
      }
    >
      {/* Stats Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {[
          { label: "Total Projects", value: stats?.totalProjects ?? 0, icon: Film, tone: "text-violet-400" },
          { label: "AI Clips Generated", value: stats?.totalClips ?? 0, icon: Scissors, tone: "text-cyan-400" },
          { label: "Ready Exports", value: stats?.totalExports ?? 0, icon: Download, tone: "text-lime-400" },
          { label: "Credits Balance", value: stats?.credits ?? 0, icon: Coins, tone: "text-amber-400" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{stat.label}</span>
                <Icon className={`h-4 w-4 ${stat.tone}`} />
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-white">
                {stat.value}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Projects Grid */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-lg font-bold text-white">Your Video Projects</h2>
        <Link href="/exports" className="text-xs font-semibold text-cyan-300 hover:text-cyan-200">
          View Export Center →
        </Link>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-white/[0.04] animate-pulse border border-white/10" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card className="p-12 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-violet-400 mb-3" />
          <h3 className="font-display text-xl font-bold text-white">No projects yet</h3>
          <p className="mt-2 text-sm text-slate-400 max-w-md mx-auto">
            Upload a long-form video or paste a direct MP4 URL to automatically transcribe and extract viral short clips.
          </p>
          <Link href="/projects/new" className="mt-5 inline-block">
            <Button>Create First Project</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => {
            const isReady = proj.status === "completed";
            const targetHref = isReady
              ? `/projects/${proj.id}`
              : `/projects/${proj.id}/processing`;

            return (
              <Card
                key={proj.id}
                className="p-5 flex flex-col justify-between hover:border-violet-500/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Badge
                      variant={
                        proj.status === "completed"
                          ? "lime"
                          : proj.status === "failed" || proj.status === "cancelled"
                            ? "rose"
                            : "cyan"
                      }
                    >
                      {proj.status === "completed" ? "Ready" : proj.currentStage}
                    </Badge>
                    <span className="text-xs font-mono text-slate-400 uppercase">
                      {proj.config.aspectRatio} • {proj.config.platform}
                    </span>
                  </div>

                  <Link href={targetHref}>
                    <h3 className="font-display text-base font-bold text-white hover:text-violet-300 transition-colors line-clamp-2">
                      {proj.title}
                    </h3>
                  </Link>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Scissors className="h-3.5 w-3.5 text-violet-400" />
                      {proj.generatedClipCount || proj.config.clipCount} clips
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-cyan-400" />
                      {formatTime(proj.videoDuration || 120)} source
                    </span>
                  </div>

                  {!isReady && (
                    <div className="mt-4">
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Pipeline progress</span>
                        <span>{proj.progress}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all"
                          style={{ width: `${proj.progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between pt-4 border-t border-white/10">
                  <Link href={targetHref}>
                    <Button size="sm" variant={isReady ? "default" : "cyan"}>
                      {isReady ? "Open Clips" : "View Pipeline"}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Delete project"
                    onClick={() => deleteMutation.mutate(proj.id)}
                  >
                    <Trash2 className="h-4 w-4 text-slate-500 hover:text-rose-400" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </StudioShell>
  );
}
