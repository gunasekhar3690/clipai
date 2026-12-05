# ClipForge AI

**Turn one long video into scroll-stopping clips.**

ClipForge AI is an AI-powered short-form video clipping factory and desktop-first studio video editor built with Next.js 15+, React 19, TypeScript, Tailwind CSS, Zustand, TanStack Query, Framer Motion, and Three.js / React Three Fiber.

## Architecture Overview

ClipForge AI uses a **hybrid non-blocking architecture**:
1. **Browser Studio**: Fast 60 FPS non-destructive preview canvas, interactive waveform timeline with snap-to-sentence/scene/silence, live word-by-word captions, draggable text/branding overlays, visual grading, and undo/redo history via Zustand.
2. **REST API Layer** (`src/app/api/*`): Validates uploads/URLs (including SSRF IP blocking & rights confirmation), enforces rate limits and user ownership, manages credits, and dispatches async jobs.
3. **Background Worker Pipeline** (`src/workers/pipeline.ts`, `src/workers/runner.ts`): Executes 16 idempotent jobs (`ingest_video`, `download_video`, `probe_metadata`, `extract_audio`, `transcribe_audio`, `detect_scenes`, `detect_faces_speakers`, `analyze_transcript`, `generate_clip_candidates`, `rank_and_select_clips`, `generate_titles_metadata`, `create_thumbnails`, `render_clip`, `generate_captions`, `export_clip`, `cleanup_expired_files`).
4. **Media & AI Integrations**:
   - **Whisper Adapter** (`src/lib/ai/whisper.ts`): Connects to OpenAI Whisper / self-hosted `faster-whisper`, with deterministic word-level timestamp fallback in local studio mode.
   - **AI Clip Analyzer** (`src/lib/ai/clip-analyzer.ts`): Detects the video's likely genre from its transcript and metadata, prioritizes relevant hooks, clarity, emotional intensity, story completeness, and custom prompt alignment, and guarantees the requested clip count aligned to sentence boundaries.
   - **FFmpeg Command Builder** (`src/lib/ffmpeg/commands.ts`): Compiles production FFmpeg commands for blurred-fill vertical reframing, ASS caption burn-in, sidechain music ducking, `-14 LUFS` normalization, color grading, and H.264/H.265/WebM encoding.

## Folder Structure

```text
├── .env.example
├── README.md
├── ROADMAP.md
├── supabase/migrations/
│   └── 001_initial_schema.sql
└── src/
    ├── app/
    │   ├── api/                 # REST endpoints (projects, clips, upload, renders, exports, brand-kit, credits, auth)
    │   ├── billing/             # Account, plan upgrades, credit ledger
    │   ├── brand-kit/           # Persistent brand colors, fonts, watermark config
    │   ├── dashboard/           # Creator studio dashboard
    │   ├── docs/                # Shortcuts, API, worker pipeline & legal docs
    │   ├── exports/             # Render queue & downloadable artifacts
    │   ├── login/ & signup/     # Authentication pages
    │   ├── pricing/             # Plans & credit tiers
    │   ├── projects/
    │   │   ├── new/             # Video intake + AI configuration
    │   │   └── [id]/
    │   │       ├── page.tsx     # Ranked clip results & batch export
    │   │       ├── processing/  # Live 12-stage pipeline tracker
    │   │       └── clips/[clipId]/ # Full 3-column Clip Editor
    │   ├── settings/            # Studio & security settings
    │   ├── templates/           # 10 ready-made creator templates
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx             # Landing page with lazy-loaded Three.js 3D hero
    ├── components/
    │   ├── editor/              # PreviewCanvas, EditorTimeline, LeftPanel, RightPanel
    │   ├── landing/             # Hero3DScene (Three.js + R3F + Drei)
    │   ├── layout/              # MarketingNavbar & StudioShell
    │   └── ui/                  # Reusable accessible UI primitives
    ├── lib/
    │   ├── ai/                  # whisper.ts & clip-analyzer.ts
    │   ├── ffmpeg/              # commands.ts
    │   ├── security/            # url-validator.ts (SSRF, upload validation, rate limiter)
    │   ├── api-auth.ts
    │   ├── store-server.ts      # Persistent local DB + seed data
    │   ├── subtitles.ts         # SRT, VTT, ASS generators
    │   ├── templates.ts         # 10 templates + 6 caption presets + music tracks
    │   └── utils.ts
    ├── store/editor-store.ts    # Zustand editor state + undo/redo stack
    ├── types/index.ts           # Full TypeScript domain models
    └── workers/                 # pipeline.ts & runner.ts
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template (optional for local studio mode—works out of the box without external keys):
   ```bash
   cp .env.example .env.local
   ```
3. Start the Next.js development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).
5. (Optional) Run the standalone background cleanup/worker process:
   ```bash
   npm run worker
   ```

For speech-based recommendations on uploaded videos, install `faster-whisper` or `openai-whisper` in the Python environment used by the app, or configure `OPENAI_API_KEY` for hosted transcription. Without a transcription provider, ClipForge clearly reports that speech analysis is unavailable and falls back to video metadata and timeline highlights. After analysis, use **Export MP4** on a clip or **Download all clips**; completed files appear in the Export Center.

## Production Deployment & Scaling

- **Frontend & API**: Deploy Next.js to **Vercel** (`npm run build`).
- **Database**: Apply `supabase/migrations/001_initial_schema.sql` to **Supabase** or **Neon PostgreSQL**.
- **Object Storage**: Configure **Cloudflare R2** or **AWS S3** with signed GET/PUT URLs so large source videos bypass serverless body limits.
- **Media & AI Workers**: Deploy `src/workers/runner.ts` with **BullMQ + Redis** onto a dedicated **Railway / Fly.io / Render** container or GPU VPS with `ffmpeg`, `ffprobe`, and `faster-whisper` installed.
- **Scale Horizontally**: Split CPU/GPU queues (`transcribe_audio` on GPU instances; `render_clip` across autoscaled FFmpeg containers) and run `cleanup_expired_files` on a 30-minute cron to control storage costs.

## Legal & Content Policy

ClipForge AI is engineered strictly for user-owned uploads, licensed media, and authorized integrations. Users must confirm content ownership/rights before submitting URLs or files and may delete any project, source video, transcript, or export at any time.
# clipai
