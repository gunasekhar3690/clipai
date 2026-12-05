import fs from "fs";
import path from "path";
import type {
  Clip,
  SocialCopyTone,
  SocialPlatformKey,
  SocialPostCopy,
} from "@/types";

export interface RuntimeAiSettings {
  llmProvider: "auto" | "openai" | "gemini" | "anthropic" | "ollama";
  llmModel: string;
  ollamaUrl: string;
  whisperModel: "tiny" | "base" | "small";
  openaiApiKey?: string;
  geminiApiKey?: string;
  anthropicApiKey?: string;
}

const CONFIG_PATH = path.join(process.cwd(), ".clipforge-data", "ai-config.json");

export function getAiSettings(): RuntimeAiSettings {
  let saved: Partial<RuntimeAiSettings> = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      saved = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) as Partial<RuntimeAiSettings>;
    } catch {
      // ignore
    }
  }
  return {
    llmProvider: saved.llmProvider || (process.env.LLM_PROVIDER as RuntimeAiSettings["llmProvider"]) || "auto",
    llmModel: saved.llmModel || process.env.LLM_MODEL || "qwen3:8b",
    ollamaUrl: saved.ollamaUrl || process.env.OLLAMA_URL || "http://127.0.0.1:11434",
    whisperModel: saved.whisperModel || (process.env.WHISPER_MODEL_LOCAL as RuntimeAiSettings["whisperModel"]) || "tiny",
    openaiApiKey: saved.openaiApiKey || process.env.OPENAI_API_KEY || "",
    geminiApiKey: saved.geminiApiKey || process.env.GEMINI_API_KEY || "",
    anthropicApiKey: saved.anthropicApiKey || process.env.ANTHROPIC_API_KEY || "",
  };
}

export function saveAiSettings(next: Partial<RuntimeAiSettings>): RuntimeAiSettings {
  const merged = { ...getAiSettings(), ...next };
  const dir = path.dirname(CONFIG_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), "utf-8");
  return merged;
}

export interface GeneratedClipMetadataAndSocial {
  title: string;
  description: string;
  hashtags: string[];
  reason: string;
  socialCaptions: Record<SocialPlatformKey, SocialPostCopy>;
  modelUsed: string;
}

const EXTENDED_STOP_WORDS = new Set([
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
  "clip", "clips", "part", "highlight", "visual", "moment", "moments", "cinemas",
  "arrives", "everywhere", "december", "tickets", "bookmy", "http", "https", "www",
]);

function extractCleanHashtags(
  sourceText: string,
  videoTags: string[] = [],
  existing: string[] = []
): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();

  const pushTag = (raw: string) => {
    const cleaned = raw.replace(/[^a-zA-Z0-9]/g, "");
    if (cleaned.length < 3) return;
    const lower = cleaned.toLowerCase();
    if (EXTENDED_STOP_WORDS.has(lower) || seen.has(lower)) return;
    seen.add(lower);
    tags.push(`#${cleaned.charAt(0).toUpperCase()}${cleaned.slice(1)}`);
  };

  for (const t of videoTags) pushTag(t);

  // Extract capitalized phrases / proper nouns first (e.g. "Avengers Doomsday", "Marvel")
  const properMatches = sourceText.match(/\b[A-Z][a-zA-Z0-9]{2,}(?:\s+[A-Z][a-zA-Z0-9]{2,})?\b/g) || [];
  for (const phrase of properMatches) {
    pushTag(phrase);
    if (tags.length >= 5) break;
  }

  // Fallback to frequent meaningful nouns/words
  if (tags.length < 5) {
    const counts = new Map<string, number>();
    const tokens = sourceText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !EXTENDED_STOP_WORDS.has(w));
    for (const tok of tokens) counts.set(tok, (counts.get(tok) || 0) + 1);
    for (const [word] of Array.from(counts.entries()).sort((a, b) => b[1] - a[1])) {
      pushTag(word);
      if (tags.length >= 6) break;
    }
  }

  for (const ex of existing) {
    if (!ex.toLowerCase().includes("clipforge")) pushTag(ex);
  }

  return tags.slice(0, 6);
}

function buildSmartFallback(input: {
  clipIndex: number;
  startTime: number;
  endTime: number;
  videoTitle: string;
  videoDescription?: string;
  videoTags?: string[];
  transcriptExcerpt: string;
  platform: string;
  contentGenre?: string;
  tone: SocialCopyTone;
}): GeneratedClipMetadataAndSocial {
  const {
    clipIndex,
    startTime,
    endTime,
    videoTitle,
    videoDescription = "",
    videoTags = [],
    transcriptExcerpt,
    contentGenre,
    tone,
  } = input;

  const cleanTranscript = transcriptExcerpt
    .replace(/\s+/g, " ")
    .trim();
  const hasRealSpeech =
    Boolean(cleanTranscript) &&
    !cleanTranscript.startsWith("YouTube disabled captions") &&
    !cleanTranscript.startsWith("No spoken dialogue") &&
    !cleanTranscript.startsWith("No spoken words");

  const cleanVideoTitle = videoTitle
    .replace(/\|/g, "—")
    .replace(/\s+/g, " ")
    .trim() || "Video Highlight";

  const firstDescLine = videoDescription
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 10 && !l.startsWith("http")) || "";

  let title = "";
  let coreSummary = "";
  let hook = "";
  let reason = "";

  if (hasRealSpeech) {
    const sentences = cleanTranscript
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const substantive = sentences.filter((s) => s.split(/\s+/).length >= 4);
    const pool = substantive.length > 0 ? substantive : sentences;
    const pickedSentence = pool.length > 1 ? pool[(clipIndex - 1) % pool.length] : pool[0];
    hook = pickedSentence || sentences[0] || cleanTranscript.slice(0, 110);
    const words = hook.replace(/[^\w\s'-]/g, "").trim().split(/\s+/).slice(0, 9);
    title = words.join(" ") || `${cleanVideoTitle} — Clip ${clipIndex}`;
    coreSummary =
      sentences.slice(0, 3).join(" ") ||
      cleanTranscript.slice(0, 220);
    reason =
      contentGenre && contentGenre !== "General"
        ? `Recommended ${contentGenre.toLowerCase()} moment with a clear spoken hook`
        : "Spoken hook & high-clarity Whisper transcript segment";
  } else {
    const timeLabel = `${Math.floor(startTime / 60)}:${String(Math.floor(startTime % 60)).padStart(2, "0")}–${Math.floor(endTime / 60)}:${String(Math.floor(endTime % 60)).padStart(2, "0")}`;
    const shortTitle = cleanVideoTitle.split("—")[0].trim();
    const angleLabels = [
      "Opening Scene",
      "Key Reveal",
      "Peak Action Moment",
      "Standout Highlight",
      "Climax Sequence",
      "Finale Tease",
    ];
    const angle = angleLabels[(clipIndex - 1) % angleLabels.length];
    title = `${shortTitle}: ${angle} (${timeLabel})`;
    hook = firstDescLine
      ? `${shortTitle} — ${firstDescLine}`
      : `${shortTitle} (${angle})`;
    coreSummary = firstDescLine
      ? `${firstDescLine} Watch the ${Math.round(endTime - startTime)}-second ${angle.toLowerCase()} from ${cleanVideoTitle}.`
      : `Watch the ${Math.round(endTime - startTime)}-second ${angle.toLowerCase()} from ${cleanVideoTitle}.`;
    reason =
      contentGenre && contentGenre !== "General"
        ? `${angle} recommended for ${contentGenre.toLowerCase()} content`
        : `${angle} extracted from ${cleanVideoTitle}`;
  }

  const hashtags = extractCleanHashtags(
    `${cleanVideoTitle} ${firstDescLine} ${hasRealSpeech ? cleanTranscript : ""}`,
    videoTags
  );

  const toneLead =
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
    const mergedTags = Array.from(new Set([...extraTags, ...hashtags])).slice(0, 6);
    const fullPost = mergedTags.length > 0 ? `${body}\n\n${mergedTags.join(" ")}` : body;
    return { platform, headline, body, hashtags: mergedTags, fullPost };
  };

  const igBodyText =
    coreSummary.trim().toLowerCase() === hook.trim().toLowerCase()
      ? `${toneLead}${hook}\n\nSave this & share what stood out most to you below.`
      : `${toneLead}${hook}\n\n${coreSummary}\n\nSave this & share what stood out most to you below.`;
  const fbBodyText =
    coreSummary.trim().toLowerCase() === hook.trim().toLowerCase()
      ? `${toneLead}${hook}\n\nWhat do you think of this moment? Drop a comment!`
      : `${toneLead}${hook}\n\n${coreSummary}\n\nWhat do you think of this moment? Drop a comment!`;
  const ytBodyText =
    coreSummary.trim().toLowerCase() === title.trim().toLowerCase()
      ? title
      : `${title}\n\n${coreSummary}`;

  const socialCaptions: Record<SocialPlatformKey, SocialPostCopy> = {
    instagram: makePost("instagram", title, igBodyText, ["#Reels"]),
    youtube: makePost("youtube", `${title} #Shorts`, ytBodyText, ["#Shorts"]),
    facebook: makePost("facebook", title, fbBodyText, []),
    tiktok: makePost(
      "tiktok",
      title,
      `${toneLead}${hook.length > 130 ? `${hook.slice(0, 127)}...` : hook}`,
      ["#ForYou"]
    ),
    linkedin: makePost(
      "linkedin",
      title,
      `${title}\n\n${coreSummary}\n\nKey highlight from ${cleanVideoTitle}.`,
      []
    ),
    x: makePost(
      "x",
      title,
      `${toneLead}${hook}`.slice(0, 210),
      hashtags.slice(0, 3)
    ),
  };

  return {
    title,
    description: coreSummary,
    hashtags,
    reason,
    socialCaptions,
    modelUsed: "video-context-analyzer",
  };
}

function buildLlmPrompt(input: {
  clipIndex: number;
  startTime: number;
  endTime: number;
  videoTitle: string;
  videoDescription?: string;
  videoTags?: string[];
  transcriptExcerpt: string;
  contentGenre?: string;
  tone: SocialCopyTone;
}): string {
  return `You are an expert short-form social media strategist. Generate metadata and ready-to-post social captions STRICTLY based on the actual video details below. Do NOT invent unrelated marketing topics.

VIDEO TITLE: ${input.videoTitle}
VIDEO DESCRIPTION: ${(input.videoDescription || "N/A").slice(0, 600)}
VIDEO TAGS: ${(input.videoTags || []).join(", ") || "N/A"}
DETECTED CONTENT GENRE: ${input.contentGenre || "General"}
CLIP WINDOW: ${input.startTime.toFixed(1)}s to ${input.endTime.toFixed(1)}s (Clip #${input.clipIndex})
SPOKEN TRANSCRIPT IN THIS CLIP: ${input.transcriptExcerpt || "None / Instrumental or visual scene"}
DESIRED TONE: ${input.tone}

Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "title": "Punchy specific clip title (max 70 chars)",
  "description": "Natural 1-2 sentence clip summary based on the actual video",
  "hashtags": ["#Tag1", "#Tag2", "#Tag3", "#Tag4", "#Tag5"],
  "reason": "Short reason why this segment is engaging",
  "instagram": "Ready-to-post Instagram Reels caption with hashtags",
  "youtube": "Ready-to-post YouTube Shorts description with #Shorts and hashtags",
  "facebook": "Ready-to-post Facebook Reels caption with engagement question",
  "tiktok": "Punchy short TikTok caption with hashtags",
  "linkedin": "Professional LinkedIn post context with hashtags",
  "x": "Concise X post under 260 chars with 2-3 hashtags"
}`;
}

function parseLlmJson(
  rawText: string,
  fallback: GeneratedClipMetadataAndSocial,
  modelUsed: string
): GeneratedClipMetadataAndSocial {
  try {
    // Strip <think>...</think> blocks (e.g. from qwen3) and markdown fences
    const cleaned = rawText
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/```json|```/gi, "")
      .trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;

    const hashtags = Array.isArray(parsed.hashtags)
      ? parsed.hashtags.map((h) => String(h).trim()).filter((h) => h.startsWith("#")).slice(0, 7)
      : fallback.hashtags;

    const str = (key: string, def: string) =>
      typeof parsed[key] === "string" && parsed[key].trim().length > 4
        ? parsed[key].trim()
        : def;

    const title = str("title", fallback.title);
    const description = str("description", fallback.description);
    const reason = str("reason", fallback.reason);

    const makeSocial = (
      platform: SocialPlatformKey,
      val: string
    ): SocialPostCopy => ({
      platform,
      headline: title,
      body: val,
      hashtags,
      fullPost: val,
    });

    return {
      title,
      description,
      hashtags: hashtags.length > 0 ? hashtags : fallback.hashtags,
      reason,
      socialCaptions: {
        instagram: makeSocial("instagram", str("instagram", fallback.socialCaptions.instagram.fullPost)),
        youtube: makeSocial("youtube", str("youtube", fallback.socialCaptions.youtube.fullPost)),
        facebook: makeSocial("facebook", str("facebook", fallback.socialCaptions.facebook.fullPost)),
        tiktok: makeSocial("tiktok", str("tiktok", fallback.socialCaptions.tiktok.fullPost)),
        linkedin: makeSocial("linkedin", str("linkedin", fallback.socialCaptions.linkedin.fullPost)),
        x: makeSocial("x", str("x", fallback.socialCaptions.x.fullPost)),
      },
      modelUsed,
    };
  } catch {
    return fallback;
  }
}

async function callOpenAi(prompt: string, apiKey: string, model: string): Promise<string | null> {
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model.includes("gpt") ? model : "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.6,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content || null;
  } catch {
    return null;
  }
}

async function callGemini(prompt: string, apiKey: string, model: string): Promise<string | null> {
  try {
    const m = model.includes("gemini") ? model : "gemini-2.0-flash";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.6 },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
  } catch {
    return null;
  }
}

async function callAnthropic(prompt: string, apiKey: string, model: string): Promise<string | null> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model.includes("claude") ? model : "claude-3-5-sonnet-latest",
        max_tokens: 900,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      content?: Array<{ text?: string }>;
    };
    return data.content?.[0]?.text || null;
  } catch {
    return null;
  }
}

async function callOllama(prompt: string, ollamaUrl: string, model: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    const res = await fetch(`${ollamaUrl.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        messages: [{ role: "user", content: prompt }],
        options: { temperature: 0.6 },
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content || null;
  } catch {
    return null;
  }
}

export async function generateClipMetadataAndSocialWithLlm(input: {
  clipIndex: number;
  startTime: number;
  endTime: number;
  videoTitle: string;
  videoDescription?: string;
  videoTags?: string[];
  transcriptExcerpt: string;
  platform: string;
  contentGenre?: string;
  tone?: SocialCopyTone;
}): Promise<GeneratedClipMetadataAndSocial> {
  const tone = input.tone || "engaging";
  const fallback = buildSmartFallback({ ...input, tone });
  const settings = getAiSettings();
  const prompt = buildLlmPrompt({ ...input, tone });

  if ((settings.llmProvider === "openai" || settings.llmProvider === "auto") && settings.openaiApiKey) {
    const raw = await callOpenAi(prompt, settings.openaiApiKey, settings.llmModel);
    if (raw) return parseLlmJson(raw, fallback, `openai:${settings.llmModel}`);
  }

  if ((settings.llmProvider === "gemini" || settings.llmProvider === "auto") && settings.geminiApiKey) {
    const raw = await callGemini(prompt, settings.geminiApiKey, settings.llmModel);
    if (raw) return parseLlmJson(raw, fallback, `gemini:${settings.llmModel}`);
  }

  if ((settings.llmProvider === "anthropic" || settings.llmProvider === "auto") && settings.anthropicApiKey) {
    const raw = await callAnthropic(prompt, settings.anthropicApiKey, settings.llmModel);
    if (raw) return parseLlmJson(raw, fallback, `anthropic:${settings.llmModel}`);
  }

  if (settings.llmProvider === "ollama" || settings.llmProvider === "auto") {
    const model = settings.llmModel.includes("gpt") || settings.llmModel.includes("gemini")
      ? "qwen3:8b"
      : settings.llmModel;
    const raw = await callOllama(prompt, settings.ollamaUrl, model);
    if (raw) return parseLlmJson(raw, fallback, `ollama:${model}`);
  }

  return fallback;
}
