"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Clapperboard,
  Coins,
  CreditCard,
  Download,
  FolderKanban,
  HelpCircle,
  LayoutTemplate,
  Palette,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Moon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/components/theme-context";
import type { User } from "@/types";

const STUDIO_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: FolderKanban },
  { href: "/projects/new", label: "New Project", icon: Plus },
  { href: "/exports", label: "Export Center", icon: Download },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/brand-kit", label: "Brand Kit", icon: Palette },
  { href: "/billing", label: "Billing", icon: CreditCard },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/docs", label: "Docs", icon: HelpCircle },
];

export function MarketingNavbar() {
  const { theme, toggleTheme } = useTheme();
  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeAction = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0A0A0F]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 shadow-lg shadow-violet-600/30">
            <Clapperboard className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            ClipForge <span className="text-violet-400">AI</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-300 md:flex">
          <a href="#features" className="hover:text-white transition-colors">
            Features
          </a>
          <a href="#workflow" className="hover:text-white transition-colors">
            How it works
          </a>
          <Link href="/templates" className="hover:text-white transition-colors">
            Templates
          </Link>
          <Link href="/pricing" className="hover:text-white transition-colors">
            Pricing
          </Link>
          <Link href="/docs" className="hover:text-white transition-colors">
            Docs
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            aria-label={themeAction}
            title={themeAction}
            onClick={toggleTheme}
          >
            <ThemeIcon className="h-4 w-4" />
          </Button>
          <Link href="/login">
            <Button variant="ghost" size="sm">
              Log in
            </Button>
          </Link>
          <Link href="/dashboard">
            <Button size="sm" variant="secondary">
              Studio
            </Button>
          </Link>
          <Link href="/projects/new">
            <Button size="sm">
              <Sparkles className="h-4 w-4" />
              Create clips free
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function StudioShell({
  children,
  title,
  subtitle,
  actions,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeAction = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  const { data } = useQuery<{ user: User }>({
    queryKey: ["session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
  });

  const user = data?.user;

  return (
    <div className="min-h-screen bg-[#0A0A0F] studio-grid-bg text-slate-100">
      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="border-b border-white/10 bg-[#0D0D14]/95 backdrop-blur-xl lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 shadow-md shadow-violet-600/30">
                <Clapperboard className="h-4 w-4 text-white" />
              </div>
              <span className="font-display text-base font-bold text-white">
                ClipForge <span className="text-violet-400">AI</span>
              </span>
            </Link>
            <Badge variant="lime" className="text-[10px]">
              STUDIO
            </Badge>
          </div>

          <div className="p-4">
            <Link href="/projects/new">
              <Button className="w-full justify-center">
                <Plus className="h-4 w-4" />
                New Clip Project
              </Button>
            </Link>
          </div>

          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-6">
            {STUDIO_NAV.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/dashboard" && pathname.startsWith("/projects/") && !pathname.includes("/new"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap",
                    active
                      ? "bg-violet-600/20 text-white border border-violet-500/30"
                      : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                  )}
                >
                  <Icon className={cn("h-4 w-4", active ? "text-violet-400" : "text-slate-400")} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* User Credits Card */}
          <div className="hidden lg:block mt-auto p-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Available Credits</span>
                <Badge variant="cyan" className="uppercase text-[10px]">
                  {user?.plan || "pro"}
                </Badge>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <Coins className="h-4 w-4 text-lime-400" />
                <span className="font-display text-2xl font-bold text-white">
                  {user?.credits ?? 240}
                </span>
                <span className="text-xs text-slate-400">credits</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {user?.email || "demo@clipforge.ai"}
              </p>
              <Link href="/billing" className="mt-3 block">
                <Button variant="secondary" size="sm" className="w-full">
                  Manage Plan & Credits
                </Button>
              </Link>
            </div>
          </div>
        </aside>

        {/* Main workspace */}
        <main className="flex-1 min-w-0">
          {(title || actions) && (
            <header className="border-b border-white/10 bg-[#0A0A0F]/60 backdrop-blur-md px-6 py-5">
              <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  {title && (
                    <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                      {title}
                    </h1>
                  )}
                  {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={themeAction}
                    title={themeAction}
                    onClick={toggleTheme}
                  >
                    <ThemeIcon className="h-4 w-4" />
                  </Button>
                  {actions}
                </div>
              </div>
            </header>
          )}
          <div className="mx-auto max-w-7xl p-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
