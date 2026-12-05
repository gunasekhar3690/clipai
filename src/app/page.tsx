"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Captions,
  CheckCircle2,
  Cpu,
  Film,
  Layers,
  Music,
  Play,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import { MarketingNavbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const Hero3DScene = dynamic(
  () => import("@/components/landing/hero-3d").then((m) => m.Hero3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] sm:h-[480px] w-full items-center justify-center rounded-3xl border border-white/10 bg-[#11111B]">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Sparkles className="h-4 w-4 text-violet-400 animate-spin" />
          Initializing 3D Studio Engine...
        </div>
      </div>
    ),
  }
);

const FEATURES = [
  {
    icon: Sparkles,
    title: "AI Hook & Segment Detection",
    description:
      "Scores opening 2–5s hooks, vocal energy, scene cuts, and story completeness—never hard-cuts mid-word.",
    accent: "text-violet-400",
  },
  {
    icon: Captions,
    title: "Word-Level Whisper Captions",
    description:
      "Karaoke highlighting, TikTok/Podcast/Neon presets, editable transcript, burned-in render or SRT/VTT export.",
    accent: "text-lime-400",
  },
  {
    icon: Scissors,
    title: "Auto-Reframe & Safe Zones",
    description:
      "Instant 9:16, 1:1, 4:5, and 16:9 cropping with speaker tracking, blurred fill, and TikTok/Reels/Shorts safe guides.",
    accent: "text-cyan-400",
  },
  {
    icon: Music,
    title: "Studio Audio & Ducking",
    description:
      "Replace audio, mix background music with automatic speech ducking, -14 LUFS normalization, and noise cleanup.",
    accent: "text-violet-400",
  },
  {
    icon: Layers,
    title: "10 Creator Templates & Brand Kit",
    description:
      "One-click layouts for Podcasts, SaaS Demos, Fitness, News, and Courses with persistent logos and colors.",
    accent: "text-cyan-400",
  },
  {
    icon: Zap,
    title: "Non-Blocking FFmpeg Queue",
    description:
      "Batch render H.264, H.265, and WebM clips asynchronously with progress tracking, retries, and auto-expiring links.",
    accent: "text-lime-400",
  },
];

const PLANS = [
  {
    name: "Free",
    price: "\$0",
    period: "/mo",
    credits: "30 credits / mo",
    features: ["720p & 1080p exports", "AI clip detection (up to 5 clips)", "SRT & VTT captions", "3 templates"],
    cta: "Start Free",
    popular: false,
  },
  {
    name: "Creator",
    price: "\$29",
    period: "/mo",
    credits: "150 credits / mo",
    features: ["1080p MP4 & WebM exports", "Up to 15 clips per video", "All 10 studio templates", "Custom Brand Kit"],
    cta: "Choose Creator",
    popular: false,
  },
  {
    name: "Pro",
    price: "\$69",
    period: "/mo",
    credits: "500 credits / mo",
    features: ["4K & H.265 exports", "Up to 30 clips + AI prompts", "Batch export queue", "Priority GPU workers"],
    cta: "Go Pro",
    popular: true,
  },
  {
    name: "Agency",
    price: "\$179",
    period: "/mo",
    credits: "2,000 credits / mo",
    features: ["Multi-brand workspaces", "API & webhook automation", "Dedicated render concurrency", "72h signed CDN storage"],
    cta: "Scale Agency",
    popular: false,
  },
];

const FAQS = [
  {
    q: "How does ClipForge AI avoid cutting mid-sentence?",
    a: "Our segmenter pairs Whisper word-level timestamps with pause detection and punctuation boundaries so every clip starts on a clean hook and ends on a natural breath or sentence finish.",
  },
  {
    q: "Can I submit any video link?",
    a: "You can upload MP4, MOV, or WebM files directly or submit direct/authorized video URLs. All users must confirm they own or hold rights to process submitted media.",
  },
  {
    q: "Do edits modify my original video?",
    a: "Never. The browser editor runs non-destructively in real time and compiles your timeline, framing, captions, audio ducking, and color grade into an FFmpeg render job only when you export.",
  },
  {
    q: "Can I export captions separately without burning them in?",
    a: "Yes. Every render job lets you toggle burned-in ASS captions independently from downloadable SRT and WebVTT files.",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [quickUrl, setQuickUrl] = useState("");
  const [quickCount, setQuickCount] = useState(5);

  const handleQuickStart = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (quickUrl.trim()) params.set("url", quickUrl.trim());
    params.set("clips", String(quickCount));
    router.push(`/projects/new?${params.toString()}`);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0F] studio-grid-bg text-slate-50">
      <MarketingNavbar />

      {/* HERO SECTION */}
      <section className="relative mx-auto max-w-7xl px-4 pt-12 pb-20 sm:px-6 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6"
          >
            <Badge variant="default" className="mb-5 px-3 py-1">
              <Sparkles className="h-3.5 w-3.5 text-lime-400" />
              AI Clip Factory + Full Studio Video Editor
            </Badge>

            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-6xl leading-[1.06]">
              Turn one long video into{" "}
              <span className="bg-gradient-to-r from-violet-400 via-cyan-300 to-lime-300 bg-clip-text text-transparent">
                scroll-stopping clips.
              </span>
            </h1>

            <p className="mt-5 text-lg text-slate-300 max-w-xl leading-relaxed">
              Paste a link. Choose your number of clips. Let AI find, cut, caption,
              reframe, and style the best moments—then fine-tune every frame in our
              60 FPS dark studio editor.
            </p>

            {/* Paste Link -> Get Clips Interactive Input */}
            <form
              onSubmit={handleQuickStart}
              className="mt-8 rounded-2xl border border-white/15 bg-[#12121D]/90 p-2.5 shadow-2xl shadow-violet-950/30 backdrop-blur-xl"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  value={quickUrl}
                  onChange={(e) => setQuickUrl(e.target.value)}
                  placeholder="Paste MP4, Google Drive, or authorized video URL..."
                  className="border-0 bg-transparent focus:ring-0 h-11 text-sm flex-1"
                />
                <div className="flex items-center gap-2 px-2">
                  <select
                    aria-label="Number of clips"
                    value={quickCount}
                    onChange={(e) => setQuickCount(Number(e.target.value))}
                    className="h-10 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-semibold text-white focus:outline-none"
                  >
                    <option value={3} className="bg-zinc-900">3 clips</option>
                    <option value={5} className="bg-zinc-900">5 clips</option>
                    <option value={10} className="bg-zinc-900">10 clips</option>
                    <option value={15} className="bg-zinc-900">15 clips</option>
                  </select>
                  <Button type="submit" size="lg" className="h-11 px-5 shrink-0">
                    Create clips free
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 pb-1 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-lime-400" />
                  Upload MP4/MOV/WebM or link content you own or hold rights to
                </span>
                <Link
                  href="/projects/proj-demo-001"
                  className="text-cyan-300 hover:text-cyan-200 font-medium flex items-center gap-1"
                >
                  <Play className="h-3 w-3" />
                  Inspect live demo project
                </Link>
              </div>
            </form>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link href="/dashboard">
                <Button variant="secondary" size="lg">
                  Open Studio Dashboard
                </Button>
              </Link>
              <a href="#workflow">
                <Button variant="ghost" size="lg">
                  See how it works
                </Button>
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <Hero3DScene />
          </motion.div>
        </div>
      </section>

      {/* BEFORE / AFTER TRANSFORMATION */}
      <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="cyan" className="mb-3">
            <Cpu className="h-3.5 w-3.5" />
            12-Stage Async AI & Media Pipeline
          </Badge>
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            From 60-minute raw recording to 10 social-ready clips
          </h2>
          <p className="mt-3 text-slate-400">
            Non-blocking background workers probe, transcribe, detect hooks, rank segments, and render in parallel.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-6 border-white/10">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
              01. Input Source
            </div>
            <div className="rounded-xl border border-white/10 bg-black/50 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600/20 text-violet-400">
                  <Film className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold text-white text-sm">Founder_Podcast_Ep42.mp4</p>
                  <p className="text-xs text-slate-400">16:9 • 1920×1080 • 58m 14s</p>
                </div>
              </div>
              <div className="mt-4 h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-full bg-gradient-to-r from-violet-500 to-cyan-400" />
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Requested: <span className="text-white font-semibold">10 clips</span> • 30s • 9:16 • TikTok captions
              </p>
            </div>
          </Card>

          <Card className="p-6 border-violet-500/30 glow-violet">
            <div className="text-xs font-mono uppercase tracking-wider text-violet-300 mb-3">
              02. AI Analysis & Scoring
            </div>
            <div className="space-y-2.5">
              {[
                { label: "Whisper Word Timestamps", val: "99.2% sync", color: "text-lime-400" },
                { label: "Hook Strength (0–3s)", val: "96 / 100", color: "text-cyan-300" },
                { label: "Sentence Boundary Snap", val: "Zero mid-word cuts", color: "text-violet-300" },
                { label: "Speaker Face Tracking", val: "Auto-centered 9:16", color: "text-lime-400" },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5 text-xs"
                >
                  <span className="text-slate-300">{row.label}</span>
                  <span className={`font-semibold ${row.color}`}>{row.val}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 border-cyan-500/25 glow-cyan">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-300 mb-3">
              03. Ranked Vertical Outputs
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { rank: "#1", score: 96, tag: "Hook" },
                { rank: "#2", score: 92, tag: "Insight" },
                { rank: "#3", score: 89, tag: "Story" },
              ].map((clip) => (
                <div
                  key={clip.rank}
                  className="aspect-[9/16] rounded-xl border border-white/15 bg-gradient-to-b from-violet-900/40 via-zinc-900 to-cyan-950/40 p-2 flex flex-col justify-between"
                >
                  <Badge variant="lime" className="text-[10px] w-fit px-1.5 py-0">
                    {clip.score}
                  </Badge>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded bg-lime-400/80" />
                    <div className="h-1.5 w-3/4 rounded bg-white/70" />
                    <p className="text-[10px] font-semibold text-slate-200">{clip.rank} {clip.tag}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>

      {/* FEATURES GRID */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <Badge variant="lime" className="mb-3">
              <Wand2 className="h-3.5 w-3.5" />
              Creator Studio Capabilities
            </Badge>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              Everything required from intake to export
            </h2>
          </div>
          <Link href="/projects/proj-demo-001/clips/clip-demo-001">
            <Button variant="cyan">
              Launch Clip Editor Demo
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="p-6 hover:border-violet-500/35 transition-colors">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.05] border border-white/10 mb-4">
                  <Icon className={`h-5 w-5 ${feat.accent}`} />
                </div>
                <h3 className="font-display text-lg font-bold text-white">{feat.title}</h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">{feat.description}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center max-w-xl mx-auto mb-12">
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            Predictable creator & agency pricing
          </h2>
          <p className="mt-3 text-slate-400">
            Start free with 30 credits. Upgrade or top up packs anytime.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((plan) => (
            <Card
              key={plan.name}
              className={`p-6 flex flex-col justify-between ${
                plan.popular ? "border-violet-500/60 glow-violet" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-white">{plan.name}</h3>
                  {plan.popular && <Badge variant="lime">Most Popular</Badge>}
                </div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-bold text-white">{plan.price}</span>
                  <span className="text-sm text-slate-400">{plan.period}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-cyan-300">{plan.credits}</p>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-lime-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link href="/billing" className="mt-6 block">
                <Button variant={plan.popular ? "default" : "secondary"} className="w-full">
                  {plan.cta}
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <h2 className="font-display text-2xl font-bold text-white text-center mb-8">
          Frequently asked questions
        </h2>
        <div className="space-y-4">
          {FAQS.map((item) => (
            <Card key={item.q}>
              <CardContent className="p-5">
                <h3 className="font-semibold text-white">{item.q}</h3>
                <p className="mt-1.5 text-sm text-slate-400">{item.a}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-[#07070B] py-10 px-4 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row text-xs text-slate-500">
          <div>
            <span className="font-semibold text-slate-300">ClipForge AI</span> — Built for
            creators, podcasters, and media teams. Only upload or link content you own or
            have explicit rights to process.
          </div>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-white">Dashboard</Link>
            <Link href="/templates" className="hover:text-white">Templates</Link>
            <Link href="/pricing" className="hover:text-white">Pricing</Link>
            <Link href="/docs" className="hover:text-white">Legal & Docs</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
