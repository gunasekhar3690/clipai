"use client";

import Link from "next/link";
import { ArrowRight, LayoutTemplate } from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { EDITOR_TEMPLATES } from "@/lib/templates";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function TemplatesGalleryPage() {
  return (
    <StudioShell
      title="Creator Templates Gallery"
      actions={
        <Link href="/projects/new">
          <Button size="sm">Create Project With Template</Button>
        </Link>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {EDITOR_TEMPLATES.map((tpl) => (
          <Card key={tpl.id} className="overflow-hidden flex flex-col justify-between">
            <div>
              <div
                className={`h-32 bg-gradient-to-br ${tpl.previewGradient} p-4 flex flex-col justify-between border-b border-white/10`}
              >
                <div className="flex items-center justify-between">
                  <Badge variant="muted">{tpl.category}</Badge>
                  <Badge variant="lime">{tpl.aspectRatio}</Badge>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono text-white/90">
                  <LayoutTemplate className="h-4 w-4" />
                  {tpl.resolutionPreset} • {tpl.captionPreset} captions
                </div>
              </div>
              <div className="p-5">
                <h3 className="font-display text-lg font-bold text-white">{tpl.name}</h3>
                <p className="mt-1.5 text-sm text-slate-400">{tpl.description}</p>
              </div>
            </div>
            <div className="px-5 pb-5">
              <Link href="/projects/proj-demo-001/clips/clip-demo-001">
                <Button variant="secondary" size="sm" className="w-full">
                  Preview in Clip Editor
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </StudioShell>
  );
}
