import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { UPLOADS_DIR } from "@/lib/store-server";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileName: string }> }
) {
  const { fileName } = await context.params;
  const safeName = path.basename(fileName);
  const fullPath = path.join(UPLOADS_DIR, safeName);

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Video not found." }, { status: 404 });
  }

  const stat = fs.statSync(fullPath);
  const total = stat.size;
  const ext = path.extname(safeName).toLowerCase();
  const contentType =
    ext === ".webm" ? "video/webm" : ext === ".mov" ? "video/quicktime" : "video/mp4";

  const range = req.headers.get("range");
  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 1024 * 1024 * 2, total - 1);
    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(fullPath, { start, end });
    let closed = false;
    const webStream = new ReadableStream({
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

    return new NextResponse(webStream, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(chunkSize),
        "Content-Type": contentType,
      },
    });
  }

  const buffer = fs.readFileSync(fullPath);
  return new NextResponse(buffer, {
    headers: {
      "Content-Length": String(total),
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
    },
  });
}
