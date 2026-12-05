import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { createInitialPipelineSteps, getDb, saveDb } from "@/lib/store-server";
import { cancelProjectPipeline, runProjectPipeline } from "@/workers/pipeline";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const project = db.projects.find(
    (p) => p.id === id && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const clipCount = db.clips.filter((c) => c.projectId === id).length;

  return NextResponse.json({
    id: project.id,
    status: project.status,
    progress: project.progress,
    currentStage: project.currentStage,
    pipelineSteps: project.pipelineSteps,
    error: project.error,
    clipCount,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const project = db.projects.find(
    (p) => p.id === id && (p.userId === user.id || p.userId === "user-demo-001")
  );
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const body = (await req.json()) as { action?: "cancel" | "retry" };
  if (body.action === "cancel") {
    cancelProjectPipeline(id);
    project.status = "cancelled";
    project.currentStage = "Cancelled by user";
    saveDb(db);
    return NextResponse.json({ project });
  }

  if (body.action === "retry") {
    project.status = "queued";
    project.progress = 0;
    project.error = undefined;
    project.pipelineSteps = createInitialPipelineSteps();
    saveDb(db);
    void runProjectPipeline(id, true);
    return NextResponse.json({ project });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
