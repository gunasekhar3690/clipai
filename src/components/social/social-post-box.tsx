"use client";

import { useEffect, useState } from "react";
import { Check, Copy, RefreshCw, Share2 } from "lucide-react";
import type {
  SocialCopyTone,
  SocialPlatformKey,
  SocialPostCopy,
} from "@/types";
import { Button } from "@/components/ui/button";

const PLATFORM_TABS: Array<{ id: SocialPlatformKey; label: string }> = [
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
  { id: "facebook", label: "Facebook" },
  { id: "tiktok", label: "TikTok" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
];

export function SocialPostBox({
  clipId,
  initialCaptions,
  compact = false,
}: {
  clipId: string;
  initialCaptions?: Record<SocialPlatformKey, SocialPostCopy>;
  compact?: boolean;
}) {
  const [captions, setCaptions] = useState(initialCaptions);
  const [platform, setPlatform] = useState<SocialPlatformKey>("instagram");
  const [tone, setTone] = useState<SocialCopyTone>("engaging");
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialCaptions) setCaptions(initialCaptions);
  }, [initialCaptions]);

  if (!captions) return null;

  const active = captions[platform] || captions.instagram;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.fullPost);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRegenerate = async (nextTone: SocialCopyTone) => {
    setTone(nextTone);
    setRegenerating(true);
    try {
      const res = await fetch(`/api/clips/${clipId}/social-copy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tone: nextTone }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          socialCaptions: Record<SocialPlatformKey, SocialPostCopy>;
        };
        setCaptions(data.socialCaptions);
      }
    } finally {
      setRegenerating(false);
    }
  };

  const handleTextEdit = (val: string) => {
    setCaptions((prev) =>
      prev
        ? {
            ...prev,
            [platform]: {
              ...prev[platform],
              body: val,
              fullPost: val,
            },
          }
        : prev
    );
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      await fetch(`/api/clips/${clipId}/social-copy`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform, fullPost: active.fullPost }),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#0A0A12] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
          <Share2 className="h-3.5 w-3.5" />
          Ready-to-Post Social Context
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Social post tone"
            value={tone}
            onChange={(e) => void handleRegenerate(e.target.value as SocialCopyTone)}
            className="h-7 rounded-lg border border-white/12 bg-black/60 px-2 text-[11px] text-slate-200"
          >
            <option value="engaging">Engaging</option>
            <option value="viral">Viral Hook</option>
            <option value="professional">Professional</option>
            <option value="educational">Educational</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-[11px]"
            disabled={regenerating}
            onClick={() => void handleRegenerate(tone)}
            title="Regenerate social post text"
          >
            <RefreshCw className={`h-3 w-3 ${regenerating ? "animate-spin" : ""}`} />
          </Button>
          <Button
            size="sm"
            variant={copied ? "lime" : "cyan"}
            className="h-7 px-2.5 text-[11px]"
            onClick={handleCopy}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied!" : "Copy Post"}
          </Button>
        </div>
      </div>

      {/* Platform Tabs */}
      <div className="flex flex-wrap gap-1">
        {PLATFORM_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPlatform(tab.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              platform === tab.id
                ? "bg-violet-600 text-white"
                : "bg-white/[0.04] text-slate-400 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Editable Post Text Box directly below the clip */}
      <textarea
        value={active.fullPost}
        onChange={(e) => handleTextEdit(e.target.value)}
        onBlur={() => void saveEdit()}
        rows={compact ? 4 : 5}
        className="w-full rounded-xl border border-white/10 bg-black/50 p-2.5 text-xs text-slate-200 leading-relaxed focus:border-violet-500 focus:outline-none resize-y"
      />
      {saving && (
        <p className="text-[10px] text-slate-500">Saving custom post text...</p>
      )}
    </div>
  );
}
