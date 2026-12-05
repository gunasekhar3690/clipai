import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { getAiSettings, saveAiSettings, type RuntimeAiSettings } from "@/lib/ai/llm-generator";

export async function GET() {
  await getAuthenticatedUser();
  const s = getAiSettings();
  return NextResponse.json({
    settings: {
      llmProvider: s.llmProvider,
      llmModel: s.llmModel,
      ollamaUrl: s.ollamaUrl,
      whisperModel: s.whisperModel,
      hasOpenAiKey: Boolean(s.openaiApiKey),
      hasGeminiKey: Boolean(s.geminiApiKey),
      hasAnthropicKey: Boolean(s.anthropicApiKey),
    },
  });
}

export async function PUT(req: NextRequest) {
  await getAuthenticatedUser();
  const body = (await req.json()) as Partial<RuntimeAiSettings>;
  const updated = saveAiSettings({
    ...(body.llmProvider ? { llmProvider: body.llmProvider } : {}),
    ...(body.llmModel ? { llmModel: body.llmModel } : {}),
    ...(body.ollamaUrl ? { ollamaUrl: body.ollamaUrl } : {}),
    ...(body.whisperModel ? { whisperModel: body.whisperModel } : {}),
    ...(body.openaiApiKey !== undefined && body.openaiApiKey.trim()
      ? { openaiApiKey: body.openaiApiKey.trim() }
      : {}),
    ...(body.geminiApiKey !== undefined && body.geminiApiKey.trim()
      ? { geminiApiKey: body.geminiApiKey.trim() }
      : {}),
    ...(body.anthropicApiKey !== undefined && body.anthropicApiKey.trim()
      ? { anthropicApiKey: body.anthropicApiKey.trim() }
      : {}),
  });

  return NextResponse.json({
    settings: {
      llmProvider: updated.llmProvider,
      llmModel: updated.llmModel,
      ollamaUrl: updated.ollamaUrl,
      whisperModel: updated.whisperModel,
      hasOpenAiKey: Boolean(updated.openaiApiKey),
      hasGeminiKey: Boolean(updated.geminiApiKey),
      hasAnthropicKey: Boolean(updated.anthropicApiKey),
    },
  });
}
