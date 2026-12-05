import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { getDb, saveDb } from "@/lib/store-server";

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

  const transcript = db.transcripts.find((t) => t.projectId === id);
  if (!transcript) {
    return NextResponse.json({ error: "Transcript not ready yet." }, { status: 404 });
  }

  return NextResponse.json({ transcript });
}

export async function PATCH(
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

  const transcript = db.transcripts.find((t) => t.projectId === id);
  if (!transcript) {
    return NextResponse.json({ error: "Transcript not found." }, { status: 404 });
  }

  const body = (await req.json()) as {
    wordId?: string;
    newWord?: string;
  };

  if (body.wordId && typeof body.newWord === "string") {
    const target = transcript.wordTimestamps.find((w) => w.id === body.wordId);
    if (target) {
      target.word = body.newWord.trim();
      transcript.fullText = transcript.wordTimestamps.map((w) => w.word).join(" ");
      saveDb(db);
    }
  }

  return NextResponse.json({ transcript });
}
