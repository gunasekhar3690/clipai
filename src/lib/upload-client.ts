interface VideoUploadResponse {
  fileName?: string;
  playbackUrl?: string;
  sizeBytes?: number;
  error?: string;
}

const oversizedUploadMessage =
  "The video exceeds the server's upload request limit. Try a smaller video or configure the hosting platform's upload limit.";

export async function readVideoUploadResponse(
  response: Response
): Promise<VideoUploadResponse & { playbackUrl: string }> {
  let data: VideoUploadResponse;

  try {
    data = (await response.json()) as VideoUploadResponse;
  } catch {
    if (response.status === 413) {
      throw new Error(oversizedUploadMessage);
    }
    throw new Error(`Upload failed: the server returned an invalid response (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(
      data.error ||
        (response.status === 413
          ? oversizedUploadMessage
          : `Upload failed (HTTP ${response.status}).`)
    );
  }

  const playbackUrl = data.playbackUrl;
  if (typeof playbackUrl !== "string" || !playbackUrl) {
    throw new Error(data.error || "Upload response did not include a playback URL.");
  }

  return { ...data, playbackUrl };
}
