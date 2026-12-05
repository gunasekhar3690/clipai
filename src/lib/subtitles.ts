import type { CaptionStyleSettings, WordTimestamp } from "@/types";
import { formatSrtTime, formatVttTime } from "@/lib/utils";

export interface SubtitleCue {
  index: number;
  start: number; // relative to clip start
  end: number;
  text: string;
  words: WordTimestamp[];
}

export function groupWordsIntoCues(
  words: WordTimestamp[],
  clipStartTime: number,
  clipEndTime: number,
  maxWordsPerLine = 4,
  uppercase = false
): SubtitleCue[] {
  const inRange = words.filter((w) => w.end > clipStartTime && w.start < clipEndTime);
  if (inRange.length === 0) return [];

  const cues: SubtitleCue[] = [];
  let bucket: WordTimestamp[] = [];

  for (let i = 0; i < inRange.length; i += 1) {
    const word = inRange[i];
    bucket.push(word);
    const endsSentence = /[.!?]$/.test(word.word.trim());
    const nextGap =
      i + 1 < inRange.length ? inRange[i + 1].start - word.end : 0;

    if (bucket.length >= maxWordsPerLine || endsSentence || nextGap > 0.55) {
      const start = Math.max(0, bucket[0].start - clipStartTime);
      const end = Math.max(start + 0.2, Math.min(clipEndTime - clipStartTime, bucket[bucket.length - 1].end - clipStartTime));
      const rawText = bucket.map((w) => w.word).join(" ");
      cues.push({
        index: cues.length + 1,
        start,
        end,
        text: uppercase ? rawText.toUpperCase() : rawText,
        words: bucket,
      });
      bucket = [];
    }
  }

  if (bucket.length > 0) {
    const start = Math.max(0, bucket[0].start - clipStartTime);
    const end = Math.max(start + 0.2, Math.min(clipEndTime - clipStartTime, bucket[bucket.length - 1].end - clipStartTime));
    const rawText = bucket.map((w) => w.word).join(" ");
    cues.push({
      index: cues.length + 1,
      start,
      end,
      text: uppercase ? rawText.toUpperCase() : rawText,
      words: bucket,
    });
  }

  return cues;
}

export function generateSrtContent(
  words: WordTimestamp[],
  clipStartTime: number,
  clipEndTime: number,
  captions?: CaptionStyleSettings
): string {
  const cues = groupWordsIntoCues(
    words,
    clipStartTime,
    clipEndTime,
    captions?.maxWordsPerLine ?? 4,
    captions?.uppercase ?? false
  );

  return cues
    .map(
      (cue) =>
        `${cue.index}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text}\n`
    )
    .join("\n");
}

export function generateVttContent(
  words: WordTimestamp[],
  clipStartTime: number,
  clipEndTime: number,
  captions?: CaptionStyleSettings
): string {
  const cues = groupWordsIntoCues(
    words,
    clipStartTime,
    clipEndTime,
    captions?.maxWordsPerLine ?? 4,
    captions?.uppercase ?? false
  );

  const body = cues
    .map(
      (cue) =>
        `${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${cue.text}\n`
    )
    .join("\n");

  return `WEBVTT\n\n${body}`;
}

export function generateAssContent(
  words: WordTimestamp[],
  clipStartTime: number,
  clipEndTime: number,
  captions: CaptionStyleSettings,
  videoWidth = 1080,
  videoHeight = 1920
): string {
  const cues = groupWordsIntoCues(
    words,
    clipStartTime,
    clipEndTime,
    captions.maxWordsPerLine,
    captions.uppercase
  );

  const toAssTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.floor((sec % 1) * 100);
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  };

  const marginV = Math.round(((100 - captions.positionY) / 100) * videoHeight);

  const header = `[Script Info]
Title: ClipForge AI Captions
ScriptType: v4.00+
PlayResX: ${videoWidth}
PlayResY: ${videoHeight}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${captions.fontFamily},${captions.fontSize},&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,${captions.outlineWidth},2,2,40,40,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const events = cues.map(
    (cue) => `Dialogue: 0,${toAssTime(cue.start)},${toAssTime(cue.end)},Default,,0,0,0,,${cue.text}`
  );

  return `${header}\n${events.join("\n")}\n`;
}
