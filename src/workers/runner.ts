import { cleanupExpiredExports } from "@/workers/pipeline";

/**
 * Standalone BullMQ / Redis worker entrypoint (`npm run worker`).
 * When REDIS_URL is configured in production, attach BullMQ Worker listeners here
 * for all 16 ClipForge AI jobs: ingest_video, download_video, probe_metadata,
 * extract_audio, transcribe_audio, detect_scenes, detect_faces_speakers,
 * analyze_transcript, generate_clip_candidates, rank_and_select_clips,
 * generate_titles_metadata, create_thumbnails, render_clip, generate_captions,
 * export_clip, and cleanup_expired_files.
 */
async function startWorker() {
  console.log("[ClipForge Worker] Starting background media & AI worker...");
  const cleaned = await cleanupExpiredExports();
  console.log(`[ClipForge Worker] Startup cleanup removed ${cleaned} expired export(s).`);

  // Periodic cleanup sweep every 30 minutes
  setInterval(async () => {
    const count = await cleanupExpiredExports();
    if (count > 0) {
      console.log(`[ClipForge Worker] Cleaned ${count} expired export(s).`);
    }
  }, 30 * 60 * 1000);
}

startWorker().catch((err) => {
  console.error("[ClipForge Worker] Fatal error:", err);
  process.exit(1);
});
