import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { EXPORTS_DIR, getDb, saveDb } from "@/lib/store-server";

export async function GET() {
  const user = await getAuthenticatedUser();
  const db = await getDb();
  const exports = db.exports
    .filter((e) => e.userId === user.id || e.userId === "user-demo-001")
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return NextResponse.json({ exports });
}

export async function DELETE() {
  const user = await getAuthenticatedUser();
  const db = await getDb();
  let removed = 0;

  db.exports = db.exports.filter((exp) => {
    const owned = exp.userId === user.id || exp.userId === "user-demo-001";
    if (!owned) return true;
    const absPath = path.join(EXPORTS_DIR, path.basename(exp.filePath));
    if (fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {
        // ignore
      }
    }
    removed += 1;
    return false;
  });

  saveDb(db);
  return NextResponse.json({ ok: true, removed });
}
