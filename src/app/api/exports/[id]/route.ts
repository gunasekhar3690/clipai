import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { EXPORTS_DIR, getDb, saveDb } from "@/lib/store-server";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getAuthenticatedUser();
  const db = await getDb();

  const exp = db.exports.find(
    (e) => e.id === id && (e.userId === user.id || e.userId === "user-demo-001")
  );
  if (!exp) {
    return NextResponse.json({ error: "Export not found." }, { status: 404 });
  }

  const absPath = path.join(EXPORTS_DIR, path.basename(exp.filePath));
  if (fs.existsSync(absPath)) {
    try {
      fs.unlinkSync(absPath);
    } catch {
      // ignore
    }
  }

  db.exports = db.exports.filter((e) => e.id !== id);
  saveDb(db);

  return NextResponse.json({ ok: true, deletedExportId: id });
}
