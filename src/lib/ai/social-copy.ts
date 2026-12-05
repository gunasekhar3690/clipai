import type {
  Clip,
  SocialCopyTone,
  SocialPlatformKey,
  SocialPostCopy,
  VideoAsset,
} from "@/types";
import { generateClipMetadataAndSocialWithLlm } from "@/lib/ai/llm-generator";

const STOP_WORDS = new Set([
  "about", "after", "again", "against", "almost", "already", "always", "another",
  "around", "because", "before", "being", "between", "could", "counterintuitive",
  "during", "every", "first", "found", "going", "having", "here", "however",
  "inside", "into", "just", "know", "like", "little", "look", "make", "many",
  "matter", "matters", "minute", "minutes", "more", "most", "much", "must",
  "never", "only", "other", "over", "people", "really", "right", "same", "short",
  "form", "should", "since", "some", "something", "still", "such", "take", "than",
  "that", "their", "them", "then", "there", "these", "they", "thing", "things",
  "think", "this", "those", "three", "through", "time", "today", "truth", "under",
  "using", "very", "video", "videos", "want", "watch", "what", "when", "where",
  "which", "while", "with", "within", "without", "would", "your", "youre",
  "clip", "clips", "part", "highlight", "visual", "moment", "moments",
]);

function extractTopicKeywords(text: string, videoTags: string[] = []): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();
  const addTag = (raw: string) => {
    const cleaned = raw.replace(/[^a-zA-Z0-9]/g, "");
    if (cleaned.length < 3) return;
    const lower = cleaned.toLowerCase();
    if (STOP_WORDS.has(lower) || seen.has(lower)) return;
    seen.add(lower);
    tags.push(`#${cleaned.charAt(0).toUpperCase()}${cleaned.slice(1)}`);
  };

  for (const t of videoTags) addTag(t);

  const proper = text.match(/\b[A-Z][a-zA-Z0-9]{2,}(?:\s+[A-Z][a-zA-Z0-9]{2,})?\b/g) || [];
  for (const p of proper) {
    addTag(p);
    if (tags.length >= 5) break;
  }

  if (tags.length < 5) {
    const counts = new Map<string, number>();
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
    for (const tok of tokens) counts.set(tok, (counts.get(tok) || 0) + 1);
    for (const [word] of Array.from(counts.entries()).sort((a, b) => b[1] - a[1])) {
      addTag(word);
      if (tags.length >= 5) break;
    }
  }
  return tags.slice(0, 6);
}

function cleanSnippet(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function generateSocialCopyForClip(
  clip: Pick<
    Clip,
    "title" | "hookQuote" | "transcriptExcerpt" | "description" | "hashtags" | "duration"
  >,
  options?: {
    projectTitle?: string;
    videoTags?: string[];
    tone?: SocialCopyTone;
  }
): Record<SocialPlatformKey, SocialPostCopy> {
  const tone = options?.tone || "engaging";
  const raw = cleanSnippet(clip.transcriptExcerpt || "");
  const isNotice =
    !raw ||
    raw.startsWith("YouTube disabled captions") ||
    raw.startsWith("No spoken dialogue") ||
    raw.startsWith("No spoken words");

  const hook = isNotice
    ? cleanSnippet(clip.title)
    : cleanSnippet(clip.hookQuote || raw.split(/(?<=[.!?])\s+/)[0] || clip.title);
  const summary = isNotice
    ? cleanSnippet(clip.description) || cleanSnippet(clip.title)
    : raw.length > 210
      ? `${raw.slice(0, 207).trim()}...`
      : raw;

  const projectLabel = options?.projectTitle ? cleanSnippet(options.projectTitle) : "";
  const derivedTags = extractTopicKeywords(
    `${projectLabel} ${clip.title} ${summary}`,
    options?.videoTags || []
  );
  const baseTags = Array.from(
    new Set([
      ...derivedTags,
      ...(clip.hashtags || []).filter(
        (t) => t.startsWith("#") && !STOP_WORDS.has(t.slice(1).toLowerCase())
      ),
    ])
  ).slice(0, 6);

  const hookPrefix =
    tone === "viral"
      ? "Don't blink — "
      : tone === "professional"
        ? "Spotlight: "
        : tone === "educational"
          ? "Breakdown: "
          : "";

  const makePost = (
    platform: SocialPlatformKey,
    headline: string,
    body: string,
    extraTags: string[]
  ): SocialPostCopy => {
    const hashtags = Array.from(new Set([...extraTags, ...baseTags])).slice(0, 6);
    const fullPost = hashtags.length > 0 ? `${body}\n\n${hashtags.join(" ")}` : body;
    return { platform, headline, body, hashtags, fullPost };
  };

  const igBody =
    summary.toLowerCase() === hook.toLowerCase()
      ? `${hookPrefix}${hook}\n\nSave this & share your thoughts below.`
      : `${hookPrefix}${hook}\n\n${summary}\n\nSave this & share your thoughts below.`;
  const fbBody =
    summary.toLowerCase() === hook.toLowerCase()
      ? `${hookPrefix}${hook}\n\nWhat do you think? Let us know in the comments!`
      : `${hookPrefix}${hook}\n\n${summary}\n\nWhat do you think? Let us know in the comments!`;
  const ytBody =
    summary.toLowerCase() === clip.title.trim().toLowerCase()
      ? `${clip.title}${projectLabel ? `\n\nFrom: ${projectLabel}` : ""}`
      : `${clip.title}\n\n${summary}${projectLabel ? `\n\nFrom: ${projectLabel}` : ""}`;

  return {
    instagram: makePost("instagram", clip.title, igBody, ["#Reels"]),
    youtube: makePost("youtube", `${clip.title} #Shorts`, ytBody, ["#Shorts"]),
    facebook: makePost("facebook", clip.title, fbBody, []),
    tiktok: makePost(
      "tiktok",
      clip.title,
      `${hookPrefix}${hook.length > 130 ? `${hook.slice(0, 127)}...` : hook}`,
      ["#ForYou"]
    ),
    linkedin: makePost(
      "linkedin",
      clip.title,
      `${clip.title}\n\n${summary}${projectLabel ? `\n\nSource: ${projectLabel}` : ""}`,
      []
    ),
    x: makePost(
      "x",
      clip.title,
      `${hookPrefix}${hook}`.slice(0, 210),
      baseTags.slice(0, 3)
    ),
  };
}

export async function generateSocialCopyWithLlm(
  clip: Clip,
  options?: {
    projectTitle?: string;
    video?: VideoAsset | null;
    tone?: SocialCopyTone;
  }
) {
  return generateClipMetadataAndSocialWithLlm({
    clipIndex: clip.index,
    startTime: clip.startTime,
    endTime: clip.endTime,
    videoTitle: options?.video?.videoTitle || options?.projectTitle || clip.title,
    videoDescription: options?.video?.videoDescription,
    videoTags: options?.video?.videoTags,
    transcriptExcerpt: clip.transcriptExcerpt,
    platform: clip.edit.framing.safeZonePlatform,
    tone: options?.tone || "engaging",
  });
}
