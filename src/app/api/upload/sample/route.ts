import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { makeId, UPLOADS_DIR } from "@/lib/store-server";

export async function POST() {
  try {
    await getAuthenticatedUser();
    const sampleSrc = path.join(
      process.cwd(),
      ".clipforge-data",
      "samples",
      "clipforge-demo-upload.mp4"
    );
    if (!fs.existsSync(sampleSrc)) {
      return NextResponse.json(
        { error: "Sample demo MP4 is not available on disk." },
        { status: 404 }
      );
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const storedName = `${makeId("upload")}.mp4`;
    const destPath = path.join(UPLOADS_DIR, storedName);
    fs.copyFileSync(sampleSrc, destPath);
    const stat = fs.statSync(destPath);

    return NextResponse.json({
      fileName: "clipforge-demo-upload.mp4",
      storedName,
      sizeBytes: stat.size,
      duration: 12,
      width: 1280,
      height: 720,
      playbackUrl: `/api/uploads/${storedName}`,
    });
  } catch {
    return NextResponse.json({ error: "Failed to load sample video." }, { status: 500 });
  }
}
