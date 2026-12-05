"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Palette, Save } from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { BrandKit, CaptionPreset } from "@/types";

export default function BrandKitPage() {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);

  const { data } = useQuery<{ brandKit: BrandKit }>({
    queryKey: ["brand-kit"],
    queryFn: async () => {
      const res = await fetch("/api/brand-kit");
      return res.json();
    },
  });

  const [form, setForm] = useState<Partial<BrandKit>>({});

  useEffect(() => {
    if (data?.brandKit) setForm(data.brandKit);
  }, [data?.brandKit]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/brand-kit", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["brand-kit"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    },
  });

  return (
    <StudioShell
      title="Brand Kit"
      actions={
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
          {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {saved ? "Brand Kit Saved" : "Save Brand Kit"}
        </Button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-6 space-y-5 lg:col-span-7">
          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1.5">
              Brand Kit Name
            </label>
            <Input
              value={form.name || ""}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1.5">
              Watermark / Logo Text
            </label>
            <Input
              value={form.logoText || ""}
              onChange={(e) => setForm({ ...form, logoText: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Primary Color
              </label>
              <input
                type="color"
                value={form.primaryColor || "#7C3AED"}
                onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                className="h-10 w-full rounded-xl bg-transparent cursor-pointer"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Secondary Color
              </label>
              <input
                type="color"
                value={form.secondaryColor || "#06B6D4"}
                onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                className="h-10 w-full rounded-xl bg-transparent cursor-pointer"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Highlight Accent
              </label>
              <input
                type="color"
                value={form.accentColor || "#A3E635"}
                onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                className="h-10 w-full rounded-xl bg-transparent cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Default Caption Preset
              </label>
              <select
                value={form.defaultCaptionPreset || "tiktok"}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultCaptionPreset: e.target.value as CaptionPreset,
                  })
                }
                className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
              >
                <option value="tiktok">TikTok Pop</option>
                <option value="podcast">Podcast Clean</option>
                <option value="bold">Bold Kinetic</option>
                <option value="neon">Neon Glow</option>
                <option value="karaoke">Karaoke</option>
                <option value="minimal">Minimal</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Watermark Position
              </label>
              <select
                value={form.watermarkPosition || "top-right"}
                onChange={(e) =>
                  setForm({
                    ...form,
                    watermarkPosition: e.target.value as BrandKit["watermarkPosition"],
                  })
                }
                className="h-10 w-full rounded-xl border border-white/12 bg-black/50 px-3 text-sm text-white"
              >
                <option value="top-left">Top Left</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </div>
          </div>
        </Card>

        {/* Live Brand Card Preview */}
        <Card className="p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-4">
              <Palette className="h-4 w-4 text-violet-400" />
              Live Brand Preview
            </div>
            <div
              className="aspect-[9/16] max-h-[380px] mx-auto rounded-2xl border border-white/15 p-5 flex flex-col justify-between"
              style={{
                background: `linear-gradient(145deg, ${form.primaryColor || "#7C3AED"}33, #0A0A0F 55%, ${form.secondaryColor || "#06B6D4"}33)`,
              }}
            >
              <div className="flex justify-end">
                <span
                  className="rounded-lg px-2.5 py-1 text-xs font-bold"
                  style={{
                    backgroundColor: form.primaryColor || "#7C3AED",
                    color: "#FFFFFF",
                    opacity: form.watermarkOpacity ?? 0.8,
                  }}
                >
                  {form.logoText || "CLIPFORGE"}
                </span>
              </div>
              <div className="text-center space-y-1">
                <span className="text-xl font-extrabold text-white">BUILD YOUR </span>
                <span
                  className="text-xl font-extrabold"
                  style={{ color: form.accentColor || "#A3E635" }}
                >
                  AUDIENCE
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </StudioShell>
  );
}
