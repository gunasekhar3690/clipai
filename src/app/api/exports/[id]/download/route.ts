import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { EXPORTS_DIR, getDb } from "@/lib/store-server";
import { generateSrtContent, generateVttContent } from "@/lib/subtitles";

function createSafeFileStream(filePath: string, opts?: { start?: number; end?: number }) {
  const stream = fs.createReadStream(filePath, opts);
  let closed = false;
  return new ReadableStream({
    start(controller) {
      stream.on("data", (chunk) => {
        if (closed) return;
        try {
          controller.enqueue(chunk);
        } catch {
          closed = true;
          stream.destroy();
        }
      });
      stream.on("end", () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
      stream.on("error", (err) => {
        if (closed) return;
        closed = true;
        try {
          controller.error(err);
        } catch {
          // ignore
        }
      });
    },
    cancel() {
      closed = true;
      stream.destroy();
    },
  });
}

function buildDownloadFilename(title: string, fallbackBase: string, ext: string): string {
  const clean = title
    .replace(/\([^)]*\)\s*$/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return clean ? `${clean}${ext}` : fallbackBase;
}

export async function GET(
  req: NextRequest,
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

  const isPreview = req.nextUrl.searchParams.get("preview") === "1";
  const absPath = path.join(EXPORTS_DIR, path.basename(exp.filePath));

  if (fs.existsSync(absPath)) {
    const stat = fs.statSync(absPath);
    const total = stat.size;
    const ext = path.extname(absPath).toLowerCase();
    const mime =
      ext === ".mp4"
        ? "video/mp4"
        : ext === ".webm"
          ? "video/webm"
          : ext === ".svg"
            ? "image/svg+xml"
            : ext === ".vtt"
              ? "text/vtt; charset=utf-8"
              : ext === ".srt"
                ? "application/x-subrip; charset=utf-8"
                : ext === ".json"
                  ? "application/json; charset=utf-8"
                  : "application/octet-stream";

    const range = req.headers.get("range");
    if (range && (ext === ".mp4" || ext === ".webm")) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1]
        ? parseInt(parts[1], 10)
        : Math.min(start + 1024 * 1024 * 2, total - 1);
      const chunkSize = end - start + 1;
      const webStream = createSafeFileStream(absPath, { start, end });

      return new NextResponse(webStream, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${total}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": mime,
        },
      });
    }

    const webStream = createSafeFileStream(absPath);
    const downloadName = buildDownloadFilename(exp.title, path.basename(exp.filePath), ext);
    const headers: Record<string, string> = {
      "Content-Type": mime,
      "Content-Length": String(total),
      "Accept-Ranges": "bytes",
    };
    if (!isPreview) {
      headers["Content-Disposition"] = `attachment; filename="${downloadName}"`;
    }
    return new NextResponse(webStream, { headers });
  }

  // Fallback for seeded demo export
  const clip = db.clips.find((c) => c.id === exp.clipId);
  if (clip) {
    const content =
      exp.format === "vtt"
        ? generateVttContent(clip.words, clip.edit.startTime, clip.edit.endTime, clip.edit.captions)
        : generateSrtContent(clip.words, clip.edit.startTime, clip.edit.endTime, clip.edit.captions);

    return new NextResponse(content, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${clip.id}.${exp.format === "vtt" ? "vtt" : "srt"}"`,
      },
    });
  }

  return NextResponse.json({ error: "Export file expired or missing." }, { status: 404 });
}
