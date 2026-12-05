import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import type { Transcript, TranscriptSegment, WordTimestamp } from "@/types";
import { resolveFfmpegBinary } from "@/lib/ffmpeg/executor";
import { getAiSettings } from "@/lib/ai/llm-generator";

export interface WhisperTranscriptionInput {
  projectId: string;
  videoId: string;
  audioPath: string;
  durationSeconds: number;
  language: string;
  titleHint?: string;
}

export interface WhisperTranscriptionOutput {
  transcript: Transcript;
  detectedDuration?: number;
  detectedTitle?: string;
}

const DEMO_SEED_SENTENCES = [
  "Most creators spend three hours editing a single episode and still miss the exact four-second hook that drives eighty percent of retention.",
  "Here is the counterintuitive truth about short-form algorithms: watch time in the first two seconds matters more than your camera gear.",
  "When we tested fifty creator channels last quarter, clips that opened with a bold tension statement outperformed slow intros by four hundred percent.",
  "Let me show you the exact framework we use to turn one sixty-minute interview into ten high-converting vertical videos.",
  "Step one is isolating moments where the speaker shifts vocal energy or pauses right before delivering a punchline.",
  "Do not cut mid-word or chop off the setup; always anchor your clip boundary to a natural breath or sentence boundary.",
  "Step two is framing for mobile safe zones so TikTok, Reels, and Shorts UI overlays never cover your captions or call to action.",
  "Notice how dynamic word-level highlighting keeps viewers locked in even when they watch on mute during their morning commute.",
  "Now let's talk about pricing and monetization: agencies charge two thousand dollars a month for manual clipping workflows you can automate in minutes.",
  "If you focus on clarity, emotional intensity, and one unmistakable takeaway per clip, every single post compounds your audience.",
  "What happens when you pair automated silence removal with subtle background music ducking? Your spoken insights feel studio-produced.",
  "The creators winning right now aren't filming more hours; they're extracting ten times more value from the long-form conversations they already record.",
];

interface PythonTranscribeResult {
  source?: string;
  language?: string;
  duration?: number;
  title?: string;
  error?: string;
  segments?: TranscriptSegment[];
  words?: WordTimestamp[];
}

function resolveLocalMediaPath(audioPath: string): string {
  if (audioPath.startsWith("/api/uploads/")) {
    const fileName = path.basename(audioPath);
    const localPath = path.join(process.cwd(), ".clipforge-data", "uploads", fileName);
    if (fs.existsSync(localPath)) return localPath;
  }
  return audioPath;
}

async function runPythonAutoCaptions(
  source: string,
  language: string
): Promise<PythonTranscribeResult | null> {
  const scriptPath = path.join(process.cwd(), "scripts", "transcribe.py");
  if (!fs.existsSync(scriptPath)) return null;

  const workDir = path.join(process.cwd(), ".clipforge-data", "audio");
  const ffmpegPath = resolveFfmpegBinary();
  const aiSettings = getAiSettings();
  const payload = JSON.stringify({
    source,
    language,
    ffmpegPath,
    workDir,
    modelSize: aiSettings.whisperModel || "base",
  });

  return new Promise((resolve) => {
    const child = spawn("python", [scriptPath], {
      cwd: process.cwd(),
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";

    const timeout = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      resolve(null);
    }, 180_000);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", () => {
      clearTimeout(timeout);
      resolve(null);
    });
    child.on("close", () => {
      clearTimeout(timeout);
      try {
        const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
        const lastLine = lines[lines.length - 1];
        if (!lastLine) {
          resolve(stderr ? { error: stderr.slice(0, 300) } : null);
          return;
        }
        resolve(JSON.parse(lastLine) as PythonTranscribeResult);
      } catch {
        resolve(null);
      }
    });

    child.stdin.write(payload);
    child.stdin.end();
  });
}

export class WhisperService {
  async transcribe(input: WhisperTranscriptionInput): Promise<Transcript> {
    const detailed = await this.transcribeDetailed(input);
    return detailed.transcript;
  }

  async transcribeDetailed(
    input: WhisperTranscriptionInput
  ): Promise<WhisperTranscriptionOutput> {
    // Only use demo script for the built-in seed project
    if (input.audioPath.startsWith("seed://")) {
      return {
        transcript: this.generateSeedDemoTranscript(input),
      };
    }

    const resolvedSource = resolveLocalMediaPath(input.audioPath);

    // 1. Run real local auto-captions via youtube-transcript-api or faster-whisper
    const pyResult = await runPythonAutoCaptions(resolvedSource, input.language);
    if (pyResult && pyResult.words && pyResult.words.length > 0) {
      const built = this.buildTranscriptFromWords(
        input.projectId,
        input.videoId,
        pyResult.language || (input.language === "auto" ? "en" : input.language),
        pyResult.words,
        pyResult.source || "faster_whisper"
      );
      return {
        transcript: built,
        detectedDuration: pyResult.duration,
        detectedTitle: pyResult.title,
      };
    }

    // 2. Try OpenAI Whisper API if API key is configured and local file exists
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey && fs.existsSync(resolvedSource)) {
      try {
        const buf = fs.readFileSync(resolvedSource);
        const form = new FormData();
        form.append("file", new Blob([buf]), path.basename(resolvedSource));
        form.append("model", process.env.WHISPER_MODEL || "whisper-1");
        form.append("response_format", "verbose_json");
        form.append("timestamp_granularities[]", "word");
        if (input.language !== "auto") {
          form.append("language", input.language);
        }

        const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
        });
        if (res.ok) {
          const data = (await res.json()) as {
            language?: string;
            words?: Array<{ word: string; start: number; end: number }>;
          };
          if (data.words && data.words.length > 0) {
            return {
              transcript: this.buildTranscriptFromWords(
                input.projectId,
                input.videoId,
                data.language || "en",
                data.words.map((w, idx) => ({
                  id: `w-${idx + 1}`,
                  word: w.word.trim(),
                  start: w.start,
                  end: w.end,
                  confidence: 0.96,
                  speaker: "Speaker 1",
                })),
                "openai_whisper"
              ),
            };
          }
        }
      } catch {
        // fall through to honest empty transcript notice
      }
    }

    // 3. Do NOT inject fake preset dialogue into user videos when speech cannot be fetched/detected
    const isYouTube = /youtube\.com|youtu\.be/i.test(input.audioPath);
    const note = isYouTube
      ? "YouTube disabled captions and blocked server audio download for this link. Upload the MP4/MOV/WebM video file directly (or in the Captions tab) for real Whisper speech-to-text auto-captions."
      : pyResult?.error
        ? `No spoken dialogue detected (${pyResult.error}). You can type or re-run Whisper auto-captions in the Clip Editor.`
        : "No spoken words were detected in this audio track.";

    return {
      transcript: {
        id: `tr-${input.videoId}`,
        videoId: input.videoId,
        projectId: input.projectId,
        language: input.language === "auto" ? "en" : input.language,
        source: "none",
        note,
        fullText: "",
        segments: [],
        wordTimestamps: [],
      },
      detectedDuration: pyResult?.duration,
      detectedTitle: pyResult?.title,
    };
  }

  private generateSeedDemoTranscript(input: WhisperTranscriptionInput): Transcript {
    const targetDuration = Math.max(45, input.durationSeconds || 180);
    const words: WordTimestamp[] = [];
    let cursor = 0.8;
    let sentenceIdx = 0;

    while (cursor < targetDuration - 1.5) {
      const sentence = DEMO_SEED_SENTENCES[sentenceIdx % DEMO_SEED_SENTENCES.length];
      const speaker = sentenceIdx % 3 === 2 ? "Guest Speaker" : "Host";
      const tokens = sentence.split(/\s+/);

      for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        const wordDur = Math.min(0.46, Math.max(0.18, token.length * 0.045));
        if (cursor + wordDur >= targetDuration) break;

        words.push({
          id: `w-${words.length + 1}`,
          word: token,
          start: Number(cursor.toFixed(3)),
          end: Number((cursor + wordDur).toFixed(3)),
          confidence: 0.95,
          speaker,
        });
        cursor += wordDur + 0.05;
      }
      cursor += 0.65;
      sentenceIdx += 1;
    }

    return this.buildTranscriptFromWords(
      input.projectId,
      input.videoId,
      input.language === "auto" ? "en" : input.language,
      words,
      "demo_seed"
    );
  }

  private buildTranscriptFromWords(
    projectId: string,
    videoId: string,
    language: string,
    words: WordTimestamp[],
    source: string
  ): Transcript {
    const segments: TranscriptSegment[] = [];
    let currentWords: WordTimestamp[] = [];

    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      currentWords.push(w);
      const isSentenceEnd = /[.!?]$/.test(w.word);
      const nextPause = i + 1 < words.length ? words[i + 1].start - w.end > 0.5 : true;

      if (isSentenceEnd || nextPause || currentWords.length >= 18) {
        segments.push({
          id: `seg-${segments.length + 1}`,
          start: currentWords[0].start,
          end: currentWords[currentWords.length - 1].end,
          text: currentWords.map((item) => item.word).join(" "),
          speaker: currentWords[0].speaker || "Speaker 1",
          words: currentWords,
        });
        currentWords = [];
      }
    }

    if (currentWords.length > 0) {
      segments.push({
        id: `seg-${segments.length + 1}`,
        start: currentWords[0].start,
        end: currentWords[currentWords.length - 1].end,
        text: currentWords.map((item) => item.word).join(" "),
        speaker: currentWords[0].speaker || "Speaker 1",
        words: currentWords,
      });
    }

    return {
      id: `tr-${videoId}`,
      videoId,
      projectId,
      language,
      source,
      fullText: segments.map((s) => s.text).join(" "),
      segments,
      wordTimestamps: words,
    };
  }
}

export const whisperService = new WhisperService();
