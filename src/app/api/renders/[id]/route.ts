import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { getDb, saveDb } from "@/lib/store-server";
import { cancelRenderJob, runRenderPipeline } from "@/workers/pipeline";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const job = db.renderJobs.find(
    (r) => r.id === id && (r.userId === user.id || r.userId === "user-demo-001")
  );
  if (!job) {
    return NextResponse.json({ error: "Render job not found." }, { status: 404 });
  }

  const artifacts = db.exports.filter((e) => e.renderJobId === id);
  return NextResponse.json({ renderJob: job, exports: artifacts });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const job = db.renderJobs.find(
    (r) => r.id === id && (r.userId === user.id || r.userId === "user-demo-001")
  );
  if (!job) {
    return NextResponse.json({ error: "Render job not found." }, { status: 404 });
  }

  const body = (await req.json()) as { action?: "retry" | "cancel" };
  if (body.action === "cancel") {
    cancelRenderJob(id);
    job.status = "cancelled";
    job.updatedAt = new Date().toISOString();
    saveDb(db);
    return NextResponse.json({ renderJob: job });
  }

  if (body.action === "retry") {
    job.status = "queued";
    job.progress = 0;
    job.error = undefined;
    job.updatedAt = new Date().toISOString();
    saveDb(db);
    void runRenderPipeline(id);
    return NextResponse.json({ renderJob: job });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const job = db.renderJobs.find(
    (r) => r.id === id && (r.userId === user.id || r.userId === "user-demo-001")
  );
  if (!job) {
    return NextResponse.json({ error: "Render job not found." }, { status: 404 });
  }

  cancelRenderJob(id);
  db.renderJobs = db.renderJobs.filter((r) => r.id !== id);
  saveDb(db);

  return NextResponse.json({ ok: true, deletedRenderJobId: id });
}
