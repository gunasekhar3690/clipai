"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { MarketingNavbar } from "@/components/layout/navbar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const PRICING_TIERS = [
  {
    name: "Free",
    price: "\$0",
    credits: "30 credits / month",
    desc: "Test the AI clipping pipeline and studio editor.",
    features: ["Up to 5 clips per video", "720p & 1080p export specs", "SRT/VTT downloads", "3 studio templates"],
  },
  {
    name: "Creator",
    price: "\$29",
    credits: "150 credits / month",
    desc: "For solo YouTubers, podcasters, and coaches.",
    features: ["Up to 15 clips per video", "1080p MP4 & WebM renders", "All 10 studio templates", "Custom Brand Kit"],
  },
  {
    name: "Pro",
    price: "\$69",
    credits: "500 credits / month",
    desc: "High-volume clipping with AI prompt steering and 4K.",
    popular: true,
    features: ["Up to 30 clips per video", "4K H.264/H.265 export", "Batch export queue", "Priority worker queue"],
  },
  {
    name: "Agency",
    price: "\$179",
    credits: "2,000 credits / month",
    desc: "Multi-client teams and automated API pipelines.",
    features: ["Multi-brand kits", "REST API & webhook access", "72h signed CDN exports", "Dedicated support"],
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#0A0A0F] studio-grid-bg text-slate-50">
      <MarketingNavbar />
      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="lime" className="mb-3">Simple Credit Pricing</Badge>
          <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">
            Scale your short-form output
          </h1>
          <p className="mt-3 text-slate-400">
            1 credit = 1 AI-generated clip. Editor tweaks and re-renders are unlimited.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PRICING_TIERS.map((tier) => (
            <Card
              key={tier.name}
              className={`p-6 flex flex-col justify-between ${
                tier.popular ? "border-violet-500/60 glow-violet" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-white">{tier.name}</h2>
                  {tier.popular && <Badge variant="lime">Popular</Badge>}
                </div>
                <p className="mt-2 text-xs text-slate-400">{tier.desc}</p>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-bold text-white">{tier.price}</span>
                  <span className="text-xs text-slate-400">/mo</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-cyan-300">{tier.credits}</p>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-lime-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link href="/billing" className="mt-6 block">
                <Button variant={tier.popular ? "default" : "secondary"} className="w-full">
                  Select {tier.name}
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
