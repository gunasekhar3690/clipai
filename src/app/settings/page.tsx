"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Cpu, ShieldCheck, Sparkles } from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Card } from "@/components/ui/card";
import { Input, Switch } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface SettingsPayload {
  llmProvider: "auto" | "openai" | "gemini" | "anthropic" | "ollama";
  llmModel: string;
  ollamaUrl: string;
  whisperModel: "tiny" | "base" | "small";
  hasOpenAiKey: boolean;
  hasGeminiKey: boolean;
  hasAnthropicKey: boolean;
}

export default function SettingsPage() {
  const [llmProvider, setLlmProvider] = useState<SettingsPayload["llmProvider"]>("auto");
  const [llmModel, setLlmModel] = useState("qwen3:8b");
  const [ollamaUrl, setOllamaUrl] = useState("http://127.0.0.1:11434");
  const [whisperModel, setWhisperModel] = useState<SettingsPayload["whisperModel"]>("base");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [anthropicApiKey, setAnthropicApiKey] = useState("");
  const [defaultFps, setDefaultFps] = useState("30");
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [saved, setSaved] = useState(false);

  const { data } = useQuery<{ settings: SettingsPayload }>({
    queryKey: ["ai-settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      return res.json();
    },
  });

  useEffect(() => {
    if (data?.settings) {
      setLlmProvider(data.settings.llmProvider);
      setLlmModel(data.settings.llmModel);
      setOllamaUrl(data.settings.ollamaUrl);
      setWhisperModel(data.settings.whisperModel);
    }
  }, [data?.settings]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          llmProvider,
          llmModel,
          ollamaUrl,
          whisperModel,
          openaiApiKey: openaiApiKey || undefined,
          geminiApiKey: geminiApiKey || undefined,
          anthropicApiKey: anthropicApiKey || undefined,
        }),
      });
      return res.json();
    },
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    },
  });

  return (
    <StudioShell
      title="Studio & AI Model Settings"
      actions={
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
          {saved ? <Check className="h-4 w-4" /> : null}
          {saved ? "Settings Saved" : "Save Settings"}
        </Button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <Sparkles className="h-5 w-5 text-violet-400" />
              AI Title, Social Copy & Whisper Models
            </div>
            <Badge variant="lime">Active</Badge>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-300 block mb-1.5">LLM Provider</label>
              <select
                value={llmProvider}
                onChange={(e) =>
                  setLlmProvider(e.target.value as SettingsPayload["llmProvider"])
                }
                className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
              >
                <option value="auto">Auto (Cloud Key → Local Ollama)</option>
                <option value="ollama">Local Ollama</option>
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1.5">LLM Model</label>
              <Input
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                placeholder="qwen3:8b / gpt-4o-mini / gemini-2.0-flash"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-300 block mb-1.5">Whisper Speech Model</label>
              <select
                value={whisperModel}
                onChange={(e) =>
                  setWhisperModel(e.target.value as SettingsPayload["whisperModel"])
                }
                className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
              >
                <option value="tiny">tiny (Fastest)</option>
                <option value="base">base (Balanced — Recommended)</option>
                <option value="small">small (Highest Local Accuracy)</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1.5">Ollama Endpoint</label>
              <Input
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <Input
              type="password"
              value={openaiApiKey}
              onChange={(e) => setOpenaiApiKey(e.target.value)}
              placeholder={
                data?.settings.hasOpenAiKey
                  ? "OpenAI API Key configured (enter to replace)"
                  : "Optional OpenAI API Key (sk-...)"
              }
            />
            <Input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder={
                data?.settings.hasGeminiKey
                  ? "Gemini API Key configured (enter to replace)"
                  : "Optional Google Gemini API Key"
              }
            />
            <Input
              type="password"
              value={anthropicApiKey}
              onChange={(e) => setAnthropicApiKey(e.target.value)}
              placeholder={
                data?.settings.hasAnthropicKey
                  ? "Anthropic API Key configured (enter to replace)"
                  : "Optional Anthropic API Key"
              }
            />
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <Cpu className="h-5 w-5 text-cyan-400" />
              Export & Pipeline Defaults
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1.5">Default Export FPS</label>
              <select
                value={defaultFps}
                onChange={(e) => setDefaultFps(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
              >
                <option value="24">24 FPS (Cinematic)</option>
                <option value="30">30 FPS (Social Standard)</option>
                <option value="60">60 FPS (High Motion)</option>
              </select>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-300">
                Send email & in-app notifications when batch exports complete
              </span>
              <Switch
                checked={emailNotifications}
                onCheckedChange={setEmailNotifications}
                label="Email notifications"
              />
            </div>
          </Card>

          <Card className="p-6 space-y-3">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
              <ShieldCheck className="h-5 w-5 text-lime-400" />
              Rights, SSRF & Storage Security
            </div>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <li>• Submitted URLs are sanitized and blocked against loopback, RFC-1918, and cloud metadata IPs.</li>
              <li>• Uploads are restricted to MP4, MOV, and WebM up to configured size limits.</li>
              <li>• Users must explicitly confirm ownership or licensing rights before pipeline ingestion.</li>
              <li>• Deleting any project removes associated videos, transcripts, clips, render jobs, and exports.</li>
            </ul>
          </Card>
        </div>
      </div>
    </StudioShell>
  );
}
