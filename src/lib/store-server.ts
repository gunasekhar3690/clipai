import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type {
  BrandKit,
  Clip,
  CreditsLedgerEntry,
  ExportArtifact,
  PipelineStepState,
  Project,
  ProjectConfig,
  RenderJob,
  Transcript,
  User,
  VideoAsset,
  WorkerJobName,
  WorkerJobRecord,
} from "@/types";
import { buildDefaultClipEdit } from "@/lib/ai/clip-analyzer";
import { whisperService } from "@/lib/ai/whisper";

const DATA_ROOT = path.join(process.cwd(), ".clipforge-data");
const DB_FILE = path.join(DATA_ROOT, "db.json");
export const UPLOADS_DIR = path.join(DATA_ROOT, "uploads");
export const EXPORTS_DIR = path.join(DATA_ROOT, "exports");

export interface DatabaseState {
  users: User[];
  projects: Project[];
  videos: VideoAsset[];
  transcripts: Transcript[];
  clips: Clip[];
  renderJobs: RenderJob[];
  exports: ExportArtifact[];
  creditsLedger: CreditsLedgerEntry[];
  brandKits: BrandKit[];
  workerJobs: WorkerJobRecord[];
}

export const PIPELINE_STAGES: Array<{ job: WorkerJobName; label: string }> = [
  { job: "ingest_video", label: "Validating source & rights" },
  { job: "download_video", label: "Ingesting video media" },
  { job: "probe_metadata", label: "Probing codec, FPS & resolution" },
  { job: "extract_audio", label: "Extracting 16kHz mono audio" },
  { job: "transcribe_audio", label: "Whisper word-level transcription" },
  { job: "detect_scenes", label: "Detecting scene & shot cuts" },
  { job: "detect_faces_speakers", label: "Tracking speaker & face framing" },
  { job: "analyze_transcript", label: "Scoring hooks, energy & topics" },
  { job: "generate_clip_candidates", label: "Aligning sentence boundaries" },
  { job: "rank_and_select_clips", label: "Ranking top viral moments" },
  { job: "generate_titles_metadata", label: "Writing titles & hashtags" },
  { job: "create_thumbnails", label: "Generating clip thumbnails" },
];

export function createInitialPipelineSteps(): PipelineStepState[] {
  return PIPELINE_STAGES.map((stage) => ({
    job: stage.job,
    label: stage.label,
    status: "pending",
    progress: 0,
  }));
}

function ensureDirectories() {
  if (!fs.existsSync(DATA_ROOT)) fs.mkdirSync(DATA_ROOT, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(EXPORTS_DIR)) fs.mkdirSync(EXPORTS_DIR, { recursive: true });
}

function generateWaveform(length = 120): number[] {
  return Array.from({ length }, (_, idx) => {
    const wave = Math.abs(Math.sin(idx * 0.37) * 0.65 + Math.cos(idx * 0.81) * 0.35);
    return Number(Math.max(0.12, Math.min(1, wave)).toFixed(2));
  });
}

async function createSeedDatabase(): Promise<DatabaseState> {
  const userId = "user-demo-001";
  const projectId = "proj-demo-001";
  const videoId = "vid-demo-001";
  const now = new Date().toISOString();

  const defaultConfig: ProjectConfig = {
    clipCount: 5,
    targetDuration: 30,
    platform: "tiktok",
    aspectRatio: "9:16",
    language: "en",
    captionStyle: "tiktok",
    autoReframe: true,
    removeSilences: true,
    addIntroOutro: true,
    mixBackgroundMusic: true,
    allowOverlap: false,
    aiInstructions: "Focus on high-retention hooks and monetization insights",
  };

  const transcript = await whisperService.transcribe({
    projectId,
    videoId,
    audioPath: "seed://masterclass.wav",
    durationSeconds: 185,
    language: "en",
  });

  const video: VideoAsset = {
    id: videoId,
    projectId,
    fileName: "creator-growth-masterclass.mp4",
    storagePath: "seed/creator-growth-masterclass.mp4",
    playbackUrl: "",
    duration: 185,
    width: 1920,
    height: 1080,
    fps: 30,
    codec: "h264",
    fileSizeBytes: 148_200_000,
    sceneTimestamps: [0, 14.2, 31.8, 49.5, 67.1, 88.4, 112.0, 138.6, 162.4],
    silenceRanges: [
      { start: 13.5, end: 14.2 },
      { start: 48.8, end: 49.5 },
      { start: 87.9, end: 88.4 },
    ],
    speakerBoxes: [
      { time: 0, x: 0.35, y: 0.14, width: 0.3, height: 0.62, speaker: "Host" },
      { time: 60, x: 0.42, y: 0.16, width: 0.28, height: 0.6, speaker: "Guest Speaker" },
    ],
    waveformPeaks: generateWaveform(160),
  };

  const seedWindows = [
    {
      start: transcript.segments[0]?.start ?? 0.8,
      end: transcript.segments[2]?.end ?? 28.4,
      score: 96,
      reason: "Strong opening hook in first 2.5 seconds",
      title: "Why Most Creators Miss the 4-Second Hook",
    },
    {
      start: transcript.segments[3]?.start ?? 29.0,
      end: transcript.segments[5]?.end ?? 58.2,
      score: 92,
      reason: "Actionable 3-step framework with high clarity",
      title: "Turn One 60-Min Interview Into 10 Shorts",
    },
    {
      start: transcript.segments[6]?.start ?? 59.0,
      end: transcript.segments[8]?.end ?? 89.5,
      score: 89,
      reason: "High-demand monetization & pricing insight",
      title: "Automating \$2,000 Agency Clipping Workflows",
    },
    {
      start: transcript.segments[9]?.start ?? 90.2,
      end: transcript.segments[11]?.end ?? 121.0,
      score: 86,
      reason: "Contrarian closing takeaway with high shareability",
      title: "Extract 10x Value From Every Conversation",
    },
    {
      start: transcript.segments[12]?.start ?? 122.0,
      end: transcript.segments[14]?.end ?? 151.0,
      score: 83,
      reason: "Crisp speaker energy & mute-friendly caption pacing",
      title: "Why Silent Mobile Viewers Stay Locked In",
    },
  ];

  const clips: Clip[] = seedWindows.map((win, idx) => {
    const clipId = `clip-demo-00${idx + 1}`;
    const safeStart = Number(win.start.toFixed(2));
    const safeEnd = Number(Math.max(safeStart + 12, win.end).toFixed(2));
    const words = transcript.wordTimestamps.filter(
      (w) => w.end > safeStart && w.start < safeEnd
    );
    const excerpt = words.map((w) => w.word).join(" ") || transcript.segments[0]?.text || "";
    const hookQuote = excerpt.split(/[.!?]/)[0] || excerpt.slice(0, 100);

    return {
      id: clipId,
      projectId,
      index: idx + 1,
      startTime: safeStart,
      endTime: safeEnd,
      duration: Number((safeEnd - safeStart).toFixed(2)),
      title: win.title,
      description: `${hookQuote}. Optimized for ${defaultConfig.platform.toUpperCase()} (${defaultConfig.aspectRatio}).`,
      hashtags: ["#ClipForgeAI", "#CreatorEconomy", "#ShortFormVideo", "#TikTokTips"],
      score: win.score,
      scoreBreakdown: {
        hookStrength: Math.min(99, win.score + 2),
        emotionalIntensity: win.score - 4,
        clarity: 94,
        storyCompleteness: 91,
        topicRelevance: win.score - 1,
        speakerEnergy: 90,
        shareability: win.score,
      },
      reason: win.reason,
      hookQuote,
      transcriptExcerpt: excerpt,
      words,
      thumbnailUrl: `/api/clips/${clipId}/thumbnail`,
      status: idx === 0 ? "exported" : "suggested",
      edit: buildDefaultClipEdit(clipId, safeStart, safeEnd, defaultConfig),
    };
  });

  const project: Project = {
    id: projectId,
    userId,
    title: "Creator Growth & AI Monetization Masterclass",
    sourceType: "direct_url",
    sourceUrl: "https://cdn.clipforge.ai/samples/creator-growth-masterclass.mp4",
    rightsConfirmed: true,
    status: "completed",
    progress: 100,
    currentStage: "Completed",
    language: "en",
    config: defaultConfig,
    pipelineSteps: PIPELINE_STAGES.map((stage) => ({
      job: stage.job,
      label: stage.label,
      status: "completed",
      progress: 100,
      startedAt: now,
      completedAt: now,
    })),
    createdAt: now,
    updatedAt: now,
  };

  const renderJobId = "render-demo-001";
  const exportId = "exp-demo-001";

  return {
    users: [
      {
        id: userId,
        email: "demo@clipforge.ai",
        name: "Alex Rivera",
        plan: "pro",
        credits: 240,
        createdAt: now,
      },
    ],
    projects: [project],
    videos: [video],
    transcripts: [transcript],
    clips,
    renderJobs: [
      {
        id: renderJobId,
        clipId: clips[0].id,
        projectId,
        userId,
        clipTitle: clips[0].title,
        status: "complete",
        progress: 100,
        settings: {
          format: "mp4_h264",
          resolutionPreset: "1080x1920",
          width: 1080,
          height: 1920,
          fps: 30,
          videoBitrateKbps: 6500,
          crf: 19,
          audioCodec: "aac",
          audioBitrateKbps: 192,
          burnCaptions: true,
          includeSrt: true,
          includeVtt: true,
          includeThumbnail: true,
        },
        ffmpegCommand: `ffmpeg -y -ss ${clips[0].startTime} -t ${clips[0].duration} -i "creator-growth-masterclass.mp4" -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,ass='captions.ass'" -c:v libx264 -crf 19 -c:a aac -b:a 192k "clip-demo-001.mp4"`,
        outputPath: "exports/clip-demo-001.srt",
        createdAt: now,
        updatedAt: now,
      },
    ],
    exports: [
      {
        id: exportId,
        renderJobId,
        clipId: clips[0].id,
        projectId,
        userId,
        title: `${clips[0].title} (Captions SRT)`,
        filePath: "seed/clip-demo-001.srt",
        downloadUrl: `/api/exports/${exportId}/download`,
        format: "srt",
        resolution: "1080x1920",
        fileSizeBytes: 2480,
        expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
        createdAt: now,
      },
    ],
    creditsLedger: [
      {
        id: "cred-001",
        userId,
        amount: 250,
        reason: "Pro monthly workspace allowance",
        createdAt: now,
      },
      {
        id: "cred-002",
        userId,
        amount: -10,
        reason: "AI clip generation: Creator Growth Masterclass (5 clips)",
        createdAt: now,
      },
    ],
    brandKits: [
      {
        id: "bk-demo-001",
        userId,
        name: "ClipForge Studio Dark",
        logoText: "CLIPFORGE",
        primaryColor: "#7C3AED",
        secondaryColor: "#06B6D4",
        accentColor: "#A3E635",
        headingFont: "Space Grotesk",
        bodyFont: "Plus Jakarta Sans",
        defaultCaptionPreset: "tiktok",
        watermarkOpacity: 0.8,
        watermarkPosition: "top-right",
        updatedAt: now,
      },
    ],
    workerJobs: [],
  };
}

interface GlobalDbHolder {
  cachedDb: DatabaseState | null;
  lastMtimeMs: number;
  initPromise: Promise<DatabaseState> | null;
}

const globalForDb = globalThis as unknown as { __clipforgeDb?: GlobalDbHolder };
if (!globalForDb.__clipforgeDb) {
  globalForDb.__clipforgeDb = {
    cachedDb: null,
    lastMtimeMs: 0,
    initPromise: null,
  };
}

export async function getDb(): Promise<DatabaseState> {
  const holder = globalForDb.__clipforgeDb!;
  ensureDirectories();

  if (fs.existsSync(DB_FILE)) {
    try {
      const stat = fs.statSync(DB_FILE);
      if (holder.cachedDb && stat.mtimeMs === holder.lastMtimeMs) {
        return holder.cachedDb;
      }
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      holder.cachedDb = JSON.parse(raw) as DatabaseState;
      holder.lastMtimeMs = stat.mtimeMs;
      return holder.cachedDb;
    } catch {
      // Fall through if file is being written or corrupted
      if (holder.cachedDb) return holder.cachedDb;
    }
  }

  if (holder.initPromise) return holder.initPromise;

  holder.initPromise = (async () => {
    const seeded = await createSeedDatabase();
    saveDb(seeded);
    return seeded;
  })();

  return holder.initPromise;
}

export function saveDb(db: DatabaseState): void {
  ensureDirectories();
  const holder = globalForDb.__clipforgeDb!;
  holder.cachedDb = db;
  const serialized = JSON.stringify(db, null, 2);
  const tmpFile = `${DB_FILE}.tmp`;
  try {
    fs.writeFileSync(tmpFile, serialized, "utf-8");
    fs.renameSync(tmpFile, DB_FILE);
  } catch {
    // Fallback for Windows/OneDrive file-sync locks on renameSync
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
    fs.writeFileSync(DB_FILE, serialized, "utf-8");
  }
  try {
    holder.lastMtimeMs = fs.statSync(DB_FILE).mtimeMs;
  } catch {
    holder.lastMtimeMs = Date.now();
  }
}

export function makeId(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}
