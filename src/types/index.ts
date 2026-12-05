export type PlanTier = "free" | "creator" | "pro" | "agency";

export type SourceType = "upload" | "direct_url" | "youtube" | "drive";

export type PlatformTarget =
  | "tiktok"
  | "reels"
  | "shorts"
  | "linkedin"
  | "x"
  | "youtube"
  | "custom";

export type AspectRatio = "9:16" | "1:1" | "4:5" | "16:9" | "custom";

export type ResolutionPreset =
  | "1080x1920"
  | "1080x1080"
  | "1080x1350"
  | "1920x1080"
  | "720p"
  | "4k"
  | "custom";

export type CaptionPreset =
  | "tiktok"
  | "podcast"
  | "minimal"
  | "bold"
  | "neon"
  | "karaoke"
  | "custom";

export type CaptionAnimation =
  | "none"
  | "pop"
  | "karaoke-fill"
  | "slide-up"
  | "fade"
  | "bounce";

export type BackgroundFillMode =
  | "blur"
  | "solid"
  | "gradient"
  | "image"
  | "transparent";

export type ProjectStatus =
  | "queued"
  | "ingesting"
  | "probing"
  | "extracting_audio"
  | "transcribing"
  | "analyzing"
  | "generating_clips"
  | "completed"
  | "failed"
  | "cancelled";

export type ClipStatus = "suggested" | "edited" | "rendering" | "exported";

export type RenderStatus =
  | "queued"
  | "processing"
  | "rendering"
  | "complete"
  | "failed"
  | "cancelled";

export type ExportFormat = "mp4_h264" | "mp4_h265" | "webm" | "srt" | "vtt" | "thumbnail";

export interface User {
  id: string;
  email: string;
  name: string;
  plan: PlanTier;
  credits: number;
  avatarUrl?: string;
  createdAt: string;
}

export interface ProjectConfig {
  clipCount: number;
  targetDuration: number; // seconds, up to 180
  platform: PlatformTarget;
  aspectRatio: AspectRatio;
  language: string; // "auto" or ISO code
  captionStyle: CaptionPreset;
  autoReframe: boolean;
  removeSilences: boolean;
  addIntroOutro: boolean;
  mixBackgroundMusic: boolean;
  allowOverlap: boolean;
  aiInstructions?: string;
}

export interface PipelineStepState {
  job: WorkerJobName;
  label: string;
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  progress: number;
  message?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface Project {
  id: string;
  userId: string;
  title: string;
  contentGenre?: string;
  sourceType: SourceType;
  sourceUrl?: string;
  rightsConfirmed: boolean;
  status: ProjectStatus;
  progress: number;
  currentStage: string;
  language: string;
  config: ProjectConfig;
  pipelineSteps: PipelineStepState[];
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VideoAsset {
  id: string;
  projectId: string;
  fileName: string;
  storagePath: string;
  playbackUrl: string;
  thumbnailUrl?: string;
  videoTitle?: string;
  videoDescription?: string;
  videoTags?: string[];
  duration: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  fileSizeBytes: number;
  sceneTimestamps: number[];
  silenceRanges: Array<{ start: number; end: number }>;
  speakerBoxes: Array<{
    time: number;
    x: number;
    y: number;
    width: number;
    height: number;
    speaker: string;
  }>;
  waveformPeaks: number[];
}

export interface WordTimestamp {
  id: string;
  word: string;
  start: number;
  end: number;
  confidence: number;
  speaker?: string;
  highlight?: boolean;
}

export interface TranscriptSegment {
  id: string;
  start: number;
  end: number;
  text: string;
  speaker?: string;
  words: WordTimestamp[];
}

export interface Transcript {
  id: string;
  videoId: string;
  projectId: string;
  language: string;
  source?: string;
  note?: string;
  fullText: string;
  segments: TranscriptSegment[];
  wordTimestamps: WordTimestamp[];
}

export interface CropAndFraming {
  aspectRatio: AspectRatio;
  resolutionPreset: ResolutionPreset;
  customWidth: number;
  customHeight: number;
  autoReframe: boolean;
  panX: number; // -100 to 100
  panY: number; // -100 to 100
  zoom: number; // 0.5 to 3.0
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
  backgroundMode: BackgroundFillMode;
  backgroundColor: string;
  backgroundGradient: string;
  backgroundBlurAmount: number;
  showSafeZones: boolean;
  safeZonePlatform: PlatformTarget;
  showGrid: boolean;
}

export interface CaptionStyleSettings {
  enabled: boolean;
  preset: CaptionPreset;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  highlightColor: string;
  backgroundColor: string;
  backgroundOpacity: number;
  outlineColor: string;
  outlineWidth: number;
  shadowColor: string;
  shadowBlur: number;
  opacity: number;
  positionY: number; // percentage 10 to 90
  animation: CaptionAnimation;
  maxWordsPerLine: number;
  uppercase: boolean;
}

export interface AudioSettings {
  originalVolume: number; // 0 to 200
  muted: boolean;
  replacedAudioName?: string;
  replacedAudioUrl?: string;
  musicTrackId?: string;
  musicTrackName?: string;
  musicVolume: number; // 0 to 100
  musicFadeIn: number; // seconds
  musicFadeOut: number; // seconds
  musicLoop: boolean;
  duckMusicUnderSpeech: boolean;
  normalizeLoudness: boolean;
  noiseReduction: boolean;
  videoFadeIn: number;
  videoFadeOut: number;
}

export interface TextOverlayItem {
  id: string;
  type: "title" | "subtitle" | "lower_third" | "cta" | "watermark" | "progress_bar";
  text: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  fontSize: number;
  fontFamily: string;
  color: string;
  backgroundColor: string;
  opacity: number;
  startOffset: number; // relative to clip start
  endOffset: number;
  animation: "none" | "fade" | "slide" | "pop";
}

export interface VisualEffectsSettings {
  brightness: number; // 50 to 150 (100 default)
  contrast: number; // 50 to 150
  saturation: number; // 0 to 200
  exposure: number; // -50 to 50
  temperature: number; // -50 to 50
  sharpness: number; // 0 to 100
  vignette: number; // 0 to 100
  blur: number; // 0 to 20
  filterPreset:
    | "none"
    | "cinematic"
    | "vivid"
    | "moody"
    | "warm"
    | "cool"
    | "bw";
  motionEffect: "none" | "zoom-in" | "zoom-out" | "pan-left" | "subtle-shake";
  transition: "none" | "crossfade" | "flash" | "slide";
}

export interface ClipEditState {
  id: string;
  clipId: string;
  startTime: number;
  endTime: number;
  snapToSentence: boolean;
  snapToScene: boolean;
  snapToSilence: boolean;
  templateId?: string;
  framing: CropAndFraming;
  captions: CaptionStyleSettings;
  audio: AudioSettings;
  overlays: TextOverlayItem[];
  effects: VisualEffectsSettings;
  updatedAt: string;
}

export interface ScoreBreakdown {
  hookStrength: number;
  emotionalIntensity: number;
  clarity: number;
  storyCompleteness: number;
  topicRelevance: number;
  speakerEnergy: number;
  shareability: number;
}

export type SocialPlatformKey =
  | "instagram"
  | "youtube"
  | "facebook"
  | "tiktok"
  | "linkedin"
  | "x";

export type SocialCopyTone = "engaging" | "viral" | "professional" | "educational";

export interface SocialPostCopy {
  platform: SocialPlatformKey;
  headline: string;
  body: string;
  hashtags: string[];
  fullPost: string;
}

export interface Clip {
  id: string;
  projectId: string;
  index: number;
  startTime: number;
  endTime: number;
  duration: number;
  title: string;
  description: string;
  hashtags: string[];
  score: number;
  scoreBreakdown: ScoreBreakdown;
  reason: string;
  hookQuote: string;
  transcriptExcerpt: string;
  words: WordTimestamp[];
  thumbnailUrl: string;
  status: ClipStatus;
  edit: ClipEditState;
  socialCaptions?: Record<SocialPlatformKey, SocialPostCopy>;
}

export interface ExportSettings {
  format: ExportFormat;
  resolutionPreset: ResolutionPreset;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  videoBitrateKbps: number;
  crf: number;
  audioCodec: "aac" | "opus";
  audioBitrateKbps: 128 | 192 | 320;
  burnCaptions: boolean;
  includeSrt: boolean;
  includeVtt: boolean;
  includeThumbnail: boolean;
}

export interface RenderJob {
  id: string;
  clipId: string;
  projectId: string;
  userId: string;
  clipTitle: string;
  status: RenderStatus;
  progress: number;
  settings: ExportSettings;
  ffmpegCommand: string;
  outputPath?: string;
  warning?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportArtifact {
  id: string;
  renderJobId: string;
  clipId: string;
  projectId: string;
  userId: string;
  title: string;
  filePath: string;
  downloadUrl: string;
  format: ExportFormat;
  resolution: string;
  fileSizeBytes: number;
  isPreviewFallback?: boolean;
  warning?: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreditsLedgerEntry {
  id: string;
  userId: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface BrandKit {
  id: string;
  userId: string;
  name: string;
  logoText: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  defaultCaptionPreset: CaptionPreset;
  watermarkOpacity: number;
  watermarkPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  updatedAt: string;
}

export interface EditorTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  platform: PlatformTarget;
  aspectRatio: AspectRatio;
  resolutionPreset: ResolutionPreset;
  captionPreset: CaptionPreset;
  backgroundMode: BackgroundFillMode;
  accentColor: string;
  previewGradient: string;
  defaultOverlays: Partial<TextOverlayItem>[];
  defaultEffects: Partial<VisualEffectsSettings>;
}

export type WorkerJobName =
  | "ingest_video"
  | "download_video"
  | "probe_metadata"
  | "extract_audio"
  | "transcribe_audio"
  | "detect_scenes"
  | "detect_faces_speakers"
  | "analyze_transcript"
  | "generate_clip_candidates"
  | "rank_and_select_clips"
  | "generate_titles_metadata"
  | "create_thumbnails"
  | "render_clip"
  | "generate_captions"
  | "export_clip"
  | "cleanup_expired_files";

export interface WorkerJobRecord {
  id: string;
  jobName: WorkerJobName;
  projectId?: string;
  clipId?: string;
  renderJobId?: string;
  idempotencyKey: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  progress: number;
  attempts: number;
  maxAttempts: number;
  logs: string[];
  error?: string;
  createdAt: string;
  updatedAt: string;
}
