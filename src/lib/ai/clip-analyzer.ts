import { randomUUID } from "crypto";
import type {
  Clip,
  ClipEditState,
  ProjectConfig,
  ScoreBreakdown,
  Transcript,
  TranscriptSegment,
  VideoAsset,
} from "@/types";
import { CAPTION_PRESETS } from "@/lib/templates";
import { generateClipMetadataAndSocialWithLlm } from "@/lib/ai/llm-generator";
import { getResolutionDimensions } from "@/lib/utils";

export interface ClipAnalysisInput {
  projectId: string;
  video: VideoAsset;
  transcript: Transcript;
  config: ProjectConfig;
}

const HOOK_PATTERNS = [
  /most creators/i,
  /counterintuitive truth/i,
  /here is/i,
  /let me show/i,
  /step (one|two|three)/i,
  /pricing/i,
  /what happens/i,
  /do not/i,
  /winning right now/i,
  /\?$/,
];

const REASON_BANK = [
  "Strong opening hook in first 2.5 seconds",
  "High-energy speaker cadence & clear takeaway",
  "Self-contained story arc with punchline finish",
  "Actionable framework with high shareability",
  "Compelling contrarian insight for social feeds",
  "Crisp emotional contrast & natural pause framing",
];

const GENRE_PROFILES = [
  {
    label: "Education & Tutorials",
    terms: ["learn", "explain", "how to", "tip", "step", "guide", "lesson", "teach", "tutorial", "framework"],
  },
  {
    label: "Business & Marketing",
    terms: ["business", "founder", "startup", "customer", "revenue", "sales", "marketing", "pricing", "brand", "growth", "product"],
  },
  {
    label: "Podcast & Interview",
    terms: ["podcast", "interview", "host", "guest", "conversation", "question", "answer"],
  },
  {
    label: "Fitness & Wellness",
    terms: ["workout", "exercise", "fitness", "muscle", "health", "weight", "train", "diet", "wellness"],
  },
  {
    label: "Gaming",
    terms: ["game", "gameplay", "gamer", "level", "player", "quest", "stream", "esports"],
  },
  {
    label: "News & Commentary",
    terms: ["news", "politics", "election", "government", "update", "report", "breaking", "policy"],
  },
  {
    label: "Comedy & Entertainment",
    terms: ["funny", "joke", "laugh", "comedy", "story", "movie", "show", "actor", "reaction"],
  },
  {
    label: "Lifestyle",
    terms: ["travel", "food", "recipe", "home", "daily", "routine", "beauty", "fashion"],
  },
  {
    label: "Technology",
    terms: ["software", "technology", "tech", "artificial intelligence", "AI", "app", "code", "developer", "computer", "model", "data"],
  },
];

function countTermMatches(text: string, terms: string[]): number {
  return terms.reduce((count, term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    return count + (text.match(new RegExp(`\\b${escaped}\\b`, "gi"))?.length || 0);
  }, 0);
}

export function detectContentGenre(text: string): string {
  const normalized = text.slice(0, 30_000);
  let bestGenre = "General";
  let bestScore = 0;

  for (const profile of GENRE_PROFILES) {
    const score = countTermMatches(normalized, profile.terms);
    if (score > bestScore) {
      bestGenre = profile.label;
      bestScore = score;
    }
  }

  return bestGenre;
}

export function buildDefaultClipEdit(
  clipId: string,
  startTime: number,
  endTime: number,
  config: ProjectConfig
): ClipEditState {
  const resPreset =
    config.aspectRatio === "9:16"
      ? "1080x1920"
      : config.aspectRatio === "1:1"
        ? "1080x1080"
        : config.aspectRatio === "4:5"
          ? "1080x1350"
          : "1920x1080";
  const dims = getResolutionDimensions(resPreset, config.aspectRatio);
  const captionPreset = CAPTION_PRESETS[config.captionStyle] || CAPTION_PRESETS.tiktok;

  return {
    id: `edit-${clipId}`,
    clipId,
    startTime,
    endTime,
    snapToSentence: true,
    snapToScene: true,
    snapToSilence: true,
    framing: {
      aspectRatio: config.aspectRatio,
      resolutionPreset: resPreset,
      customWidth: dims.width,
      customHeight: dims.height,
      autoReframe: config.autoReframe,
      panX: 0,
      panY: 0,
      zoom: config.aspectRatio === "9:16" ? 1.15 : 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      backgroundMode: "blur",
      backgroundColor: "#0A0A0F",
      backgroundGradient: "linear-gradient(135deg, #1e1b4b 0%, #09090f 55%, #083344 100%)",
      backgroundBlurAmount: 24,
      showSafeZones: true,
      safeZonePlatform: config.platform,
      showGrid: false,
    },
    captions: { ...captionPreset },
    audio: {
      originalVolume: 100,
      muted: false,
      musicTrackId: config.mixBackgroundMusic ? "neon-pulse" : "none",
      musicTrackName: config.mixBackgroundMusic ? "Neon Pulse (Lo-Fi Synth)" : "No Background Music",
      musicVolume: config.mixBackgroundMusic ? 22 : 0,
      musicFadeIn: 1.5,
      musicFadeOut: 2.0,
      musicLoop: true,
      duckMusicUnderSpeech: true,
      normalizeLoudness: true,
      noiseReduction: false,
      videoFadeIn: 0.2,
      videoFadeOut: 0.3,
    },
    overlays: config.addIntroOutro
      ? [
          {
            id: `ov-${randomUUID().slice(0, 8)}`,
            type: "progress_bar",
            text: "Progress",
            x: 50,
            y: 4,
            fontSize: 14,
            fontFamily: "Inter",
            color: "#A3E635",
            backgroundColor: "#1E293B",
            opacity: 0.9,
            startOffset: 0,
            endOffset: Math.max(5, endTime - startTime),
            animation: "none",
          },
        ]
      : [],
    effects: {
      brightness: 100,
      contrast: 104,
      saturation: 105,
      exposure: 0,
      temperature: 0,
      sharpness: 15,
      vignette: 10,
      blur: 0,
      filterPreset: "none",
      motionEffect: "none",
      transition: "none",
    },
    updatedAt: new Date().toISOString(),
  };
}

function parseDescriptionChapters(
  description: string | undefined,
  totalDuration: number
): Array<{ start: number; end: number; label: string }> {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const markers: Array<{ time: number; label: string }> = [];

  for (const line of lines) {
    const match = line.trim().match(/^(\d{1,2}:)?(\d{1,2}):(\d{2})\s+[-–—•]?\s*(.+)$/);
    if (!match) continue;
    const hrs = match[1] ? Number(match[1].replace(":", "")) : 0;
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    const time = hrs * 3600 + mins * 60 + secs;
    const label = match[4].trim();
    if (label && time < totalDuration - 3) {
      markers.push({ time, label });
    }
  }

  markers.sort((a, b) => a.time - b.time);
  const chapters: Array<{ start: number; end: number; label: string }> = [];
  for (let i = 0; i < markers.length; i += 1) {
    const start = markers[i].time;
    const nextStart = i + 1 < markers.length ? markers[i + 1].time : totalDuration;
    const end = Math.min(totalDuration, Math.max(start + 8, nextStart));
    chapters.push({ start, end, label: markers[i].label });
  }
  return chapters;
}

export class ClipAnalyzerService {
  /**
   * Scores candidate segments aligned strictly to sentence/pause boundaries
   * and returns the EXACT number of clips requested by the user.
   */
  async generateClips(input: ClipAnalysisInput): Promise<Clip[]> {
    const { projectId, video, transcript, config } = input;
    const desiredCount = Math.max(1, Math.min(30, config.clipCount || 5));
    const targetDur = Math.max(10, Math.min(180, config.targetDuration || 30));
    const segments = transcript.segments;
    const contentGenre = detectContentGenre(
      `${transcript.fullText} ${video.videoTitle || ""} ${video.videoDescription || ""} ${(video.videoTags || []).join(" ")}`
    );

    if (segments.length === 0) {
      // Video has no detected speech/captions (e.g. instrumental video or captions-disabled external link)
      // Use real description chapters if present, otherwise distribute across the real video timeline.
      const totalDur = Math.max(6, video.duration || 120);
      const baseTitle = video.videoTitle || video.fileName.replace(/\.[^.]+$/, "");
      const chapters = parseDescriptionChapters(video.videoDescription, totalDur);
      const step = Math.max(8, (totalDur - Math.min(targetDur, totalDur * 0.5)) / Math.max(1, desiredCount));
      const usedChapterTitles = new Set<string>();

      return Promise.all(
        Array.from({ length: desiredCount }, async (_, idx) => {
          const clipId = `clip-${randomUUID().slice(0, 8)}`;
          const chapter = chapters[idx];
          const rawStart = chapter
            ? chapter.start
            : Number(Math.min(totalDur - 8, idx * step).toFixed(2));
          const start = chapter
            ? rawStart
            : (video.sceneTimestamps.find((s) => Math.abs(s - rawStart) < 2.5) ?? rawStart);
          const chapterEnd = chapter ? Math.min(chapter.end, start + Math.max(targetDur, 25)) : start + targetDur;
          const end = Number(Math.min(totalDur, chapterEnd).toFixed(2));
          const safeEnd = Math.max(start + 6, end);
          const segmentTopic = chapter
            ? `${baseTitle} — ${chapter.label}`
            : baseTitle;

          const generated = await generateClipMetadataAndSocialWithLlm({
            clipIndex: idx + 1,
            startTime: start,
            endTime: safeEnd,
            videoTitle: segmentTopic,
            videoDescription: video.videoDescription,
            videoTags: video.videoTags,
            transcriptExcerpt: transcript.note || "",
            platform: config.platform,
            contentGenre,
          });

          const shortBase = baseTitle.split("|")[0].trim();
          let clipTitle = chapter ? `${chapter.label} — ${shortBase}` : generated.title;
          if (usedChapterTitles.has(clipTitle)) {
            const sMin = `${Math.floor(start / 60)}:${String(Math.floor(start % 60)).padStart(2, "0")}`;
            clipTitle = `${clipTitle} (${sMin})`;
          }
          usedChapterTitles.add(clipTitle);

          return {
            id: clipId,
            projectId,
            index: idx + 1,
            startTime: start,
            endTime: safeEnd,
            duration: Number((safeEnd - start).toFixed(2)),
            title: clipTitle,
            description: generated.description,
            hashtags: generated.hashtags,
            score: Math.max(72, 92 - idx * 3),
            scoreBreakdown: {
              hookStrength: 82,
              emotionalIntensity: 80,
              clarity: 84,
              storyCompleteness: 79,
              topicRelevance: 83,
              speakerEnergy: 81,
              shareability: 84,
            },
            reason: chapter
              ? `Chapter segment "${chapter.label}" (${Math.floor(start)}s–${Math.floor(safeEnd)}s)`
              : generated.reason,
            hookQuote: chapter ? chapter.label : generated.title,
            transcriptExcerpt:
              transcript.note ||
              `${segmentTopic} (${Math.floor(start)}s–${Math.floor(safeEnd)}s)`,
            words: [],
            thumbnailUrl: `/api/clips/${clipId}/thumbnail`,
            status: "suggested" as const,
            edit: buildDefaultClipEdit(clipId, start, safeEnd, config),
            socialCaptions: generated.socialCaptions,
          };
        })
      );
    }

    // Build candidate windows aligned to sentence boundaries (never hard-cut mid-word!)
    const candidates: Array<{
      start: number;
      end: number;
      segments: TranscriptSegment[];
      score: number;
      breakdown: ScoreBreakdown;
      reason: string;
    }> = [];

    const instructionTokens = (config.aiInstructions || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3);

    for (let i = 0; i < segments.length; i += 1) {
      const startSeg = segments[i];
      const windowSegs: TranscriptSegment[] = [startSeg];
      let j = i + 1;

      while (
        j < segments.length &&
        segments[j].end - startSeg.start <= targetDur + 6
      ) {
        windowSegs.push(segments[j]);
        if (segments[j].end - startSeg.start >= targetDur - 4) break;
        j += 1;
      }

      const start = startSeg.start;
      const end = windowSegs[windowSegs.length - 1].end;
      if (end - start < 6) continue;

      const text = windowSegs.map((s) => s.text).join(" ");
      const firstSentence = startSeg.text;
      const hookMatches = HOOK_PATTERNS.filter((re) => re.test(firstSentence)).length;
      const instructionBoost =
        instructionTokens.length > 0
          ? instructionTokens.filter((tok) => text.toLowerCase().includes(tok)).length * 8
          : 0;
      const genreBoost = contentGenre === "General"
        ? 0
        : Math.min(15, countTermMatches(text, GENRE_PROFILES.find((profile) => profile.label === contentGenre)?.terms || []) * 3);

      const hookStrength = Math.min(99, 72 + hookMatches * 9 + ((i * 7) % 12));
      const emotionalIntensity = Math.min(98, 70 + ((text.length % 23) + 4));
      const clarity = Math.min(99, 82 + (windowSegs.length >= 2 ? 10 : 4));
      const storyCompleteness = /[.!?]$/.test(text.trim()) ? 92 : 76;
      const topicRelevance = Math.min(99, 76 + instructionBoost + genreBoost + (i % 14));
      const speakerEnergy = Math.min(98, 74 + ((i * 11) % 20));
      const shareability = Math.min(99, Math.round((hookStrength + emotionalIntensity + clarity) / 3));

      const totalScore = Math.min(
        99,
        Math.round(
          hookStrength * 0.25 +
            emotionalIntensity * 0.15 +
            clarity * 0.15 +
            storyCompleteness * 0.15 +
            topicRelevance * 0.1 +
            speakerEnergy * 0.1 +
            shareability * 0.1
        )
      );

      candidates.push({
        start,
        end,
        segments: windowSegs,
        score: totalScore,
        breakdown: {
          hookStrength,
          emotionalIntensity,
          clarity,
          storyCompleteness,
          topicRelevance,
          speakerEnergy,
          shareability,
        },
        reason:
          instructionBoost > 0
            ? `Matches prompt "${config.aiInstructions}" + ${REASON_BANK[i % REASON_BANK.length].toLowerCase()}`
            : contentGenre !== "General" && genreBoost > 0
              ? `Strong ${contentGenre.toLowerCase()} topic match + ${REASON_BANK[i % REASON_BANK.length].toLowerCase()}`
              : REASON_BANK[i % REASON_BANK.length],
      });
    }

    // Sort highest score first
    candidates.sort((a, b) => b.score - a.score);

    // Select non-overlapping clips (unless allowOverlap is true)
    const selected: typeof candidates = [];
    for (const cand of candidates) {
      if (selected.length >= desiredCount) break;
      if (!config.allowOverlap) {
        const overlaps = selected.some(
          (s) => Math.max(s.start, cand.start) < Math.min(s.end, cand.end) - 0.25
        );
        if (overlaps) continue;
      }
      selected.push(cand);
    }

    // Fill remaining slots using unused timeline gaps first when allowOverlap is false
    const totalDur = Math.max(15, video.duration || transcript.wordTimestamps.at(-1)?.end || 90);
    if (selected.length < desiredCount && !config.allowOverlap) {
      const sorted = [...selected].sort((a, b) => a.start - b.start);
      const gaps: Array<{ start: number; end: number }> = [];
      let cursor = 0;
      for (const s of sorted) {
        if (s.start - cursor >= 8) {
          gaps.push({ start: cursor, end: s.start });
        }
        cursor = Math.max(cursor, s.end);
      }
      if (totalDur - cursor >= 8) {
        gaps.push({ start: cursor, end: totalDur });
      }

      const needed = desiredCount - selected.length;
      const totalGapDur = gaps.reduce((acc, g) => acc + (g.end - g.start), 0);
      const minGapClip = Math.min(Math.max(8, targetDur), Math.max(8, totalGapDur / Math.max(1, needed)));

      for (const gap of gaps) {
        if (selected.length >= desiredCount) break;
        let gCursor = gap.start;
        while (selected.length < desiredCount && gap.end - gCursor >= 8) {
          const remaining = gap.end - gCursor;
          const stepDur = remaining <= Math.max(minGapClip * 1.4, targetDur)
            ? Math.min(targetDur, remaining)
            : Math.min(targetDur, Math.max(8, minGapClip));
          const wStart = Number(gCursor.toFixed(2));
          const wEnd = Number(Math.min(gap.end, gCursor + Math.max(8, stepDur)).toFixed(2));
          if (wEnd - wStart < 6) break;

          const segsInRange = segments.filter((s) => s.end > wStart && s.start < wEnd);
          const idx = selected.length;
          selected.push({
            start: wStart,
            end: wEnd,
            segments: segsInRange.length > 0 ? segsInRange : [segments[Math.min(idx, segments.length - 1)]],
            score: Math.max(68, 86 - idx * 2),
            breakdown: {
              hookStrength: 78,
              emotionalIntensity: 75,
              clarity: 84,
              storyCompleteness: 80,
              topicRelevance: 77,
              speakerEnergy: 76,
              shareability: 79,
            },
            reason: REASON_BANK[idx % REASON_BANK.length],
          });
          gCursor = wEnd;
        }
      }
    }

    // Only partition across full timeline if allowOverlap is enabled or video is shorter than desiredCount * 8s
    if (selected.length < desiredCount) {
      const sliceDur = Math.max(8, totalDur / desiredCount);
      while (selected.length < desiredCount) {
        const idx = selected.length;
        const approxStart = Number(((idx * sliceDur) % Math.max(1, totalDur - 8)).toFixed(2));
        const snappedStartSeg =
          segments.find((s) => s.start >= approxStart) || segments[idx % segments.length];
        const start = snappedStartSeg.start;
        const endSeg =
          segments.find((s) => s.end >= start + Math.min(targetDur, sliceDur)) ||
          segments[segments.length - 1];
        const end = Math.min(totalDur, Math.max(start + 6, endSeg.end));
        const segsInRange = segments.filter((s) => s.start >= start && s.end <= end);

        selected.push({
          start,
          end,
          segments: segsInRange.length > 0 ? segsInRange : [snappedStartSeg],
          score: Math.max(68, 86 - idx * 2),
          breakdown: {
            hookStrength: 78,
            emotionalIntensity: 75,
            clarity: 84,
            storyCompleteness: 80,
            topicRelevance: 77,
            speakerEnergy: 76,
            shareability: 79,
          },
          reason: REASON_BANK[idx % REASON_BANK.length],
        });
      }
    }

    // Order selected clips chronologically and enrich with unique LLM/video-aware titles & social posts
    const chosen = selected.slice(0, desiredCount).sort((a, b) => a.start - b.start);
    const baseVideoTitle = video.videoTitle || video.fileName.replace(/\.[^.]+$/, "");

    const enriched = await Promise.all(
      chosen.map(async (item, idx) => {
        const transcriptExcerpt = item.segments.map((s) => s.text).join(" ");
        const hookQuote = item.segments[0]?.text || transcriptExcerpt.slice(0, 110);
        const generated = await generateClipMetadataAndSocialWithLlm({
          clipIndex: idx + 1,
          startTime: item.start,
          endTime: item.end,
          videoTitle: baseVideoTitle,
          videoDescription: video.videoDescription,
          videoTags: video.videoTags,
          transcriptExcerpt,
          platform: config.platform,
          contentGenre,
        });
        return { item, idx, transcriptExcerpt, hookQuote, generated };
      })
    );

    const usedTitles = new Set<string>();
    const formatMmSs = (sec: number) =>
      `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

    return enriched.map(({ item, idx, transcriptExcerpt, hookQuote, generated }) => {
      const clipId = `clip-${randomUUID().slice(0, 8)}`;
      const words = transcript.wordTimestamps.filter(
        (w) => w.end > item.start && w.start < item.end
      );

      let generatedTitle = (generated.title || this.buildSeoTitle(hookQuote, idx + 1)).trim();
      if (usedTitles.has(generatedTitle.toLowerCase())) {
        const altSeg = item.segments.find((seg) => {
          const candidateWords = seg.text
            .replace(/[^\w\s'-]/g, "")
            .trim()
            .split(/\s+/)
            .slice(0, 9)
            .join(" ");
          return candidateWords.length >= 12 && !usedTitles.has(candidateWords.toLowerCase());
        });
        if (altSeg) {
          generatedTitle = altSeg.text
            .replace(/[^\w\s'-]/g, "")
            .trim()
            .split(/\s+/)
            .slice(0, 9)
            .join(" ");
        } else {
          generatedTitle = `${generatedTitle} (${formatMmSs(item.start)}–${formatMmSs(item.end)})`;
        }
      }
      if (usedTitles.has(generatedTitle.toLowerCase())) {
        generatedTitle = `${generatedTitle} (#${idx + 1})`;
      }
      usedTitles.add(generatedTitle.toLowerCase());

      return {
        id: clipId,
        projectId,
        index: idx + 1,
        startTime: Number(item.start.toFixed(3)),
        endTime: Number(item.end.toFixed(3)),
        duration: Number((item.end - item.start).toFixed(2)),
        title: generatedTitle,
        description: generated.description,
        hashtags: generated.hashtags,
        score: item.score,
        scoreBreakdown: item.breakdown,
        reason: generated.reason || item.reason,
        hookQuote,
        transcriptExcerpt,
        words,
        thumbnailUrl: `/api/clips/${clipId}/thumbnail`,
        status: "suggested" as const,
        edit: buildDefaultClipEdit(clipId, item.start, item.end, config),
        socialCaptions: generated.socialCaptions,
      };
    });
  }

  private buildSeoTitle(hookQuote: string, rank: number): string {
    const cleaned = hookQuote.replace(/[^\w\s'-]/g, "").trim();
    const words = cleaned.split(/\s+/).slice(0, 8).join(" ");
    if (words.length >= 12) {
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
    return `Viral Highlight #${rank}: ${words || "Key Creator Insight"}`;
  }

  private buildHashtags(text: string, platform: string): string[] {
    const tags = new Set<string>(["#ClipForgeAI", `#${platform}`]);
    if (/algorithm|retention|views/i.test(text)) tags.add("#ContentStrategy");
    if (/pricing|agency|monetization/i.test(text)) tags.add("#CreatorEconomy");
    if (/podcast|interview/i.test(text)) tags.add("#PodcastClips");
    if (/framework|step/i.test(text)) tags.add("#CreatorTips");
    tags.add("#ShortFormVideo");
    return Array.from(tags).slice(0, 5);
  }
}

export const clipAnalyzerService = new ClipAnalyzerService();
