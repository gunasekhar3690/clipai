import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "ClipForge AI — Turn One Long Video Into Scroll-Stopping Clips",
  description:
    "AI-powered short-form video clipping factory and studio editor for TikTok, Instagram Reels, YouTube Shorts, LinkedIn, and X.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark">
      <body className="min-h-screen bg-[#0A0A0F] text-slate-50 antialiased selection:bg-violet-500/40 selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
