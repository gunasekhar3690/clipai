"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { PipelineStepState, ProjectStatus } from "@/types";

interface StatusResponse {
  id: string;
  status: ProjectStatus;
  progress: number;
  currentStage: string;
  pipelineSteps: PipelineStepState[];
  error?: string;
  clipCount: number;
}

export default function ProjectProcessingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const { data, refetch } = useQuery<StatusResponse>({
    queryKey: ["project-status", id],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${id}/status`);
      if (!res.ok) throw new Error("Failed to fetch status");
      return res.json();
    },
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      return st === "completed" || st === "failed" || st === "cancelled" ? false : 700;
    },
  });

  useEffect(() => {
    if (data?.status === "completed") {
      const timer = setTimeout(() => {
        router.push(`/projects/${id}`);
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [data?.status, id, router]);

  const actionMutation = useMutation({
    mutationFn: async (action: "cancel" | "retry") => {
      const res = await fetch(`/api/projects/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      return res.json();
    },
    onSuccess: () => {
      void refetch();
    },
  });

  const progress = data?.progress ?? 0;
  const steps = data?.pipelineSteps || [];

  return (
    <StudioShell
      title="AI Media & Clipping Pipeline"
      actions={
        <div className="flex items-center gap-2">
          {data?.status !== "completed" && data?.status !== "cancelled" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => actionMutation.mutate("cancel")}
            >
              Cancel Pipeline
            </Button>
          )}
          {(data?.status === "failed" || data?.status === "cancelled") && (
            <Button
              variant="cyan"
              size="sm"
              onClick={() => actionMutation.mutate("retry")}
            >
              <RefreshCw className="h-4 w-4" />
              Retry Pipeline
            </Button>
          )}
          {data?.status === "completed" && (
            <Link href={`/projects/${id}`}>
              <Button variant="lime" size="sm">
                View {data.clipCount} Generated Clips
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
      }
    >
      <Card className="p-6 mb-6 border-violet-500/30 glow-violet">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <Badge
              variant={
                data?.status === "completed"
                  ? "lime"
                  : data?.status === "failed" || data?.status === "cancelled"
                    ? "rose"
                    : "cyan"
              }
              className="mb-2"
            >
              {data?.status?.toUpperCase() || "QUEUED"}
            </Badge>
            <h2 className="font-display text-xl font-bold text-white">
              {data?.currentStage || "Initializing workers..."}
            </h2>
          </div>
          <div className="font-display text-3xl font-bold text-cyan-300">
            {progress}%
          </div>
        </div>

        <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 via-cyan-400 to-lime-400 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {data?.error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <strong>Pipeline Error:</strong> {data.error}
          </div>
        )}
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((step, idx) => (
          <Card
            key={step.job}
            className={`p-4 flex items-center justify-between ${
              step.status === "running"
                ? "border-cyan-400/50 bg-cyan-500/5"
                : step.status === "completed"
                  ? "border-lime-400/25"
                  : ""
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-xs font-mono text-slate-500 w-5">
                {String(idx + 1).padStart(2, "0")}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{step.label}</p>
                <p className="text-[11px] font-mono text-slate-400">{step.job}</p>
              </div>
            </div>
            {step.status === "completed" ? (
              <CheckCircle2 className="h-5 w-5 text-lime-400 shrink-0" />
            ) : step.status === "running" ? (
              <Loader2 className="h-5 w-5 text-cyan-400 animate-spin shrink-0" />
            ) : step.status === "failed" ? (
              <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
            ) : (
              <div className="h-4 w-4 rounded-full border border-white/20 shrink-0" />
            )}
          </Card>
        ))}
      </div>
    </StudioShell>
  );
}
