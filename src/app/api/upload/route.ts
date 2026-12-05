import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { validateVideoUpload } from "@/lib/security/url-validator";
import { makeId, UPLOADS_DIR } from "@/lib/store-server";

export async function POST(req: NextRequest) {
  try {
    await getAuthenticatedUser();
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No video file provided." }, { status: 400 });
    }

    const validation = validateVideoUpload(file.name, file.type, file.size);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const safeExt = path.extname(file.name).toLowerCase() || ".mp4";
    const storedName = `${makeId("upload")}${safeExt}`;
    const destPath = path.join(UPLOADS_DIR, storedName);

    // Stream directly to disk so large multi-GB videos don't exhaust memory
    const webStream = file.stream() as unknown as import("stream/web").ReadableStream<Uint8Array>;
    await pipeline(Readable.fromWeb(webStream), fs.createWriteStream(destPath));

    return NextResponse.json({
      fileName: file.name,
      storedName,
      sizeBytes: file.size,
      playbackUrl: `/api/uploads/${storedName}`,
    });
  } catch {
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}
